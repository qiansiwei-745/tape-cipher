"use client";

import { useEffect, useRef, useState } from "react";
import {
  Headphones,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  RefreshCw,
  Volume2,
  ShieldAlert,
} from "lucide-react";
import type { MicStatus, PlayerInfo, VoiceMode } from "@/lib/types";
import type { VoiceConnectionStatus } from "@/lib/webrtc";

interface VoiceConsoleProps {
  voiceMode: VoiceMode;
  voiceStatus: VoiceConnectionStatus;
  voiceDetail: string;
  remoteStream: MediaStream | null;
  manualMuted: boolean;
  onToggleManualMute: () => void;
  myMicStatus: MicStatus;
  autoMuteReason: string | null;
  peer: PlayerInfo | null;
  peerOnline: boolean;
  onSwitchVoiceMode: (mode: VoiceMode) => void;
  onRetryVoice: () => void;
}

function describePeerMic(micStatus?: MicStatus): { text: string; tone: string } {
  switch (micStatus) {
    case "live":
      return { text: "对方麦已开", tone: "bg-[#2A8C82] text-white" };
    case "muted_listening":
      return { text: "对方听原声·自动闭麦", tone: "bg-[#E85D2A] text-white" };
    case "muted_previewing":
      return { text: "对方试听磁带·自动静音", tone: "bg-[#D99B26] text-[#221C17]" };
    case "muted_manual":
      return { text: "对方已静音", tone: "bg-[#E5DAC7] text-[#5C5045]" };
    case "external":
      return { text: "外部语音中", tone: "bg-[#E5DAC7] text-[#5C5045]" };
    case "connecting":
      return { text: "对方连接语音中...", tone: "bg-[#F3E2BA] text-[#5C4A1E]" };
    default:
      return { text: "语音待机", tone: "bg-[#EFE6D5] text-[#685B4E]" };
  }
}

export function VoiceConsole({
  voiceMode,
  voiceStatus,
  voiceDetail,
  remoteStream,
  manualMuted,
  onToggleManualMute,
  myMicStatus,
  autoMuteReason,
  peer,
  peerOnline,
  onSwitchVoiceMode,
  onRetryVoice,
}: VoiceConsoleProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;

    if (!remoteStream) {
      el.srcObject = null;
      setAutoplayBlocked(false);
      return;
    }

    el.srcObject = remoteStream;
    el.play()
      .then(() => setAutoplayBlocked(false))
      .catch(() => setAutoplayBlocked(true));
  }, [remoteStream]);

  const handleUnlockAudio = () => {
    const el = audioRef.current;
    if (!el) return;
    el.play()
      .then(() => setAutoplayBlocked(false))
      .catch(() => {});
  };

  const peerMicBadge = describePeerMic(peer?.micStatus);
  const isAutoMuted = Boolean(autoMuteReason);

  return (
    <div className="console-card-sm rounded-xl px-3 py-2.5 sm:px-4">
      <audio ref={audioRef} autoPlay playsInline className="hidden" />

      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: My voice status + auto-mute indicator */}
        <div className="flex flex-wrap items-center gap-2">
          {voiceMode === "external" ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#2A221B] bg-[#EFE6D5] px-2.5 py-1 text-xs font-bold text-[#221C17]">
              <PhoneOff className="h-3.5 w-3.5 text-[#685B4E]" />
              外部语音模式（微信 / Discord / 线下）
            </span>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleManualMute}
                disabled={isAutoMuted}
                className={`console-btn inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${
                  isAutoMuted
                    ? "bg-[#E85D2A] text-white"
                    : manualMuted
                      ? "bg-[#E5DAC7] text-[#4E4339]"
                      : voiceStatus === "connected"
                        ? "bg-[#2A8C82] text-white"
                        : "bg-[#F3E2BA] text-[#221C17]"
                }`}
                title={isAutoMuted ? autoMuteReason ?? "" : "点击开关麦克风"}
              >
                {isAutoMuted || manualMuted ? (
                  <MicOff className="h-3.5 w-3.5" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )}
                {autoMuteReason
                  ? autoMuteReason
                  : manualMuted
                    ? "已手动闭麦（点此开麦）"
                    : voiceStatus === "connected"
                      ? "语音已连通 · 开麦中"
                      : voiceStatus === "connecting" || voiceStatus === "requesting_mic"
                        ? "语音连接中..."
                        : peerOnline
                          ? "准备连麦"
                          : "等待搭档加入连麦"}
              </button>

              {myMicStatus === "live" && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2A8C82]">
                  <Radio className="h-3.5 w-3.5 animate-pulse" />
                  LIVE
                </span>
              )}
            </>
          )}

          {/* Peer mic badge */}
          {peer && peerOnline && voiceMode === "webrtc" && (
            <span
              className={`inline-flex items-center gap-1 rounded-full border border-[#2A221B] px-2.5 py-0.5 text-[11px] font-bold ${peerMicBadge.tone}`}
            >
              {peer.name}：{peerMicBadge.text}
            </span>
          )}
        </div>

        {/* Right: Actions & Mode toggle */}
        <div className="flex items-center gap-2">
          {autoplayBlocked && (
            <button
              type="button"
              onClick={handleUnlockAudio}
              className="console-btn inline-flex items-center gap-1 rounded-lg bg-[#E85D2A] px-2.5 py-1 text-xs font-bold text-white"
            >
              <Volume2 className="h-3.5 w-3.5" />
              点此开启对方声音
            </button>
          )}

          {voiceMode === "webrtc" && (voiceStatus === "failed" || voiceStatus === "mic_denied") && (
            <button
              type="button"
              onClick={onRetryVoice}
              className="console-btn inline-flex items-center gap-1 rounded-lg bg-[#FFFDF8] px-2.5 py-1 text-xs font-bold text-[#221C17]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              重连语音
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onSwitchVoiceMode(voiceMode === "webrtc" ? "external" : "webrtc")
            }
            className="inline-flex items-center gap-1 rounded-lg border-2 border-[#2A221B] bg-[#FFFDF8] px-2.5 py-1 text-xs font-bold text-[#221C17] transition hover:bg-[#EFE6D5]"
          >
            <Headphones className="h-3.5 w-3.5" />
            {voiceMode === "webrtc" ? "改用外部语音" : "切回内置语音"}
          </button>
        </div>
      </div>

      {voiceMode === "webrtc" && voiceDetail && (voiceStatus === "failed" || voiceStatus === "mic_denied") && (
        <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-[#E85D2A]/50 bg-[#FDF0EA] px-2.5 py-1.5 text-xs font-medium text-[#9E3512]">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{voiceDetail}</span>
        </div>
      )}
    </div>
  );
}
