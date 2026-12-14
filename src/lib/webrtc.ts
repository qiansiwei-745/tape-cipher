import type { WebRtcSignalPayload } from "./types";

export type VoiceConnectionStatus =
  | "idle"
  | "requesting_mic"
  | "connecting"
  | "connected"
  | "mic_denied"
  | "failed";

function getIceServers(): RTCIceServer[] {
  const defaults: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ];

  const customRaw = process.env.NEXT_PUBLIC_ICE_SERVERS_JSON;
  if (customRaw) {
    try {
      const parsed = JSON.parse(customRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return [...defaults, ...parsed];
      }
    } catch {
      // Ignore malformed custom ICE config
    }
  }
  return defaults;
}

export class VoicePeerManager {
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private localId: string;
  private peerId: string | null = null;
  private makingOffer = false;
  private ignoreOffer = false;
  private isMuted = false;
  private pendingCandidates: RTCIceCandidateInit[] = [];
  private destroyed = false;

  private onSignal: (payload: WebRtcSignalPayload) => void;
  private onStatus: (status: VoiceConnectionStatus, detail?: string) => void;
  private onRemoteStream: (stream: MediaStream | null) => void;

  constructor(opts: {
    localId: string;
    onSignal: (payload: WebRtcSignalPayload) => void;
    onStatus: (status: VoiceConnectionStatus, detail?: string) => void;
    onRemoteStream: (stream: MediaStream | null) => void;
  }) {
    this.localId = opts.localId;
    this.onSignal = opts.onSignal;
    this.onStatus = opts.onStatus;
    this.onRemoteStream = opts.onRemoteStream;
  }

  private get polite(): boolean {
    if (!this.peerId) return true;
    return this.localId < this.peerId;
  }

  async ensureMicrophone(): Promise<boolean> {
    if (this.localStream) return true;
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      this.onStatus("mic_denied", "当前浏览器或非 HTTPS 环境不支持麦克风，请切换“外部语音模式”");
      return false;
    }

    this.onStatus("requesting_mic");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      if (this.destroyed) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      this.localStream = stream;
      this.applyMuteToTracks();
      return true;
    } catch (err) {
      const msg =
        err instanceof Error && err.name === "NotAllowedError"
          ? "未授予麦克风权限，可重新允许或切换“外部语音模式”"
          : "无法启动麦克风，建议检查设备或切换“外部语音模式”";
      this.onStatus("mic_denied", msg);
      return false;
    }
  }

  async connectToPeer(peerId: string): Promise<void> {
    if (this.destroyed || !peerId || peerId === this.localId) return;

    if (this.peerId === peerId && this.pc && this.pc.connectionState !== "failed" && this.pc.connectionState !== "closed") {
      return;
    }

    const hasMic = await this.ensureMicrophone();
    if (!hasMic || this.destroyed) return;

    this.closePeerOnly();
    this.peerId = peerId;
    this.pendingCandidates = [];
    this.onStatus("connecting");

    const pc = new RTCPeerConnection({ iceServers: getIceServers() });
    this.pc = pc;

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.ontrack = (event) => {
      const remoteStream = event.streams[0] ?? new MediaStream([event.track]);
      this.onRemoteStream(remoteStream);
    };

    pc.onicecandidate = ({ candidate }) => {
      if (candidate && this.peerId) {
        this.onSignal({
          from: this.localId,
          to: this.peerId,
          candidate: candidate.toJSON(),
        });
      }
    };

    pc.onnegotiationneeded = async () => {
      if (!this.peerId || !this.pc) return;
      try {
        this.makingOffer = true;
        await this.pc.setLocalDescription();
        if (this.pc.localDescription) {
          this.onSignal({
            from: this.localId,
            to: this.peerId,
            description: this.pc.localDescription.toJSON(),
          });
        }
      } catch (err) {
        console.warn("[WebRTC] negotiationneeded error:", err);
      } finally {
        this.makingOffer = false;
      }
    };

    pc.onconnectionstatechange = () => {
      if (!this.pc) return;
      const st = this.pc.connectionState;
      if (st === "connected") {
        this.onStatus("connected");
      } else if (st === "connecting") {
        this.onStatus("connecting");
      } else if (st === "failed") {
        this.onStatus("failed", "点对点语音连接受限（可能处于严格内网/对称 NAT），可重试或切换“外部语音模式”");
      }
    };

    // Impolite peer initiates an offer proactively to speed up connection
    if (!this.polite) {
      try {
        this.makingOffer = true;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (pc.localDescription) {
          this.onSignal({
            from: this.localId,
            to: peerId,
            description: pc.localDescription.toJSON(),
          });
        }
      } catch (err) {
        console.warn("[WebRTC] initial offer error:", err);
      } finally {
        this.makingOffer = false;
      }
    }
  }

  async handleSignal(payload: WebRtcSignalPayload): Promise<void> {
    if (this.destroyed || payload.to !== this.localId) return;

    if (!this.pc || this.peerId !== payload.from) {
      await this.connectToPeer(payload.from);
    }
    const pc = this.pc;
    if (!pc) return;

    try {
      if (payload.description) {
        const desc = payload.description;
        const offerCollision =
          desc.type === "offer" &&
          (this.makingOffer || pc.signalingState !== "stable");

        this.ignoreOffer = !this.polite && offerCollision;
        if (this.ignoreOffer) return;

        await pc.setRemoteDescription(desc);

        // Flush any queued ICE candidates
        for (const cand of this.pendingCandidates) {
          await pc.addIceCandidate(cand).catch(() => {});
        }
        this.pendingCandidates = [];

        if (desc.type === "offer") {
          await pc.setLocalDescription();
          if (pc.localDescription && this.peerId) {
            this.onSignal({
              from: this.localId,
              to: this.peerId,
              description: pc.localDescription.toJSON(),
            });
          }
        }
      } else if (payload.candidate) {
        if (!pc.remoteDescription) {
          this.pendingCandidates.push(payload.candidate);
        } else {
          await pc.addIceCandidate(payload.candidate).catch((err) => {
            if (!this.ignoreOffer) {
              console.warn("[WebRTC] addIceCandidate error:", err);
            }
          });
        }
      }
    } catch (err) {
      console.warn("[WebRTC] handleSignal error:", err);
    }
  }

  setMuted(muted: boolean): void {
    this.isMuted = muted;
    this.applyMuteToTracks();
  }

  private applyMuteToTracks(): void {
    if (!this.localStream) return;
    for (const track of this.localStream.getAudioTracks()) {
      track.enabled = !this.isMuted;
    }
  }

  private closePeerOnly(): void {
    if (this.pc) {
      this.pc.ontrack = null;
      this.pc.onicecandidate = null;
      this.pc.onnegotiationneeded = null;
      this.pc.onconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
    }
    this.peerId = null;
    this.onRemoteStream(null);
  }

  disconnect(): void {
    this.closePeerOnly();
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.onStatus("idle");
  }

  destroy(): void {
    this.destroyed = true;
    this.disconnect();
  }
}
