"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Disc3,
  Headphones,
  Loader2,
  Lock,
  Mic,
  Play,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  Square,
  Volume2,
} from "lucide-react";
import { formatDurationMMSS } from "@/lib/game-engine";
import { VoiceClipRecorder, type RecordedVoiceResult } from "@/lib/voice-recorder";
import { uploadVoiceClip } from "@/lib/voice-relay";
import type { RoomState, TrackWithUrl, VoiceClipInfo } from "@/lib/types";

interface TransmitterViewProps {
  roomState: RoomState;
  currentTrack: TrackWithUrl | undefined;
  onBeginListening: () => void;
  onFinishListening: () => void;
  onBeginRecording: () => void;
  onSubmitVoiceClip: (clip: VoiceClipInfo) => void;
  onSwitchToExternalVoice: () => void;
}

const WAVE_BAR_HEIGHTS = [
  32, 58, 44, 78, 92, 60, 48, 86, 70, 40, 64, 96, 74, 50, 82, 42, 68, 90, 56, 36,
];

function withRetryParam(url: string, attempt: number): string {
  if (attempt <= 0) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}_r=${attempt}_${Date.now()}`;
}

export function TransmitterView({
  roomState,
  currentTrack,
  onBeginListening,
  onFinishListening,
  onBeginRecording,
  onSubmitVoiceClip,
  onSwitchToExternalVoice,
}: TransmitterViewProps) {
  const { currentRound, roundPhase, settings, slots, status, code } = roomState;
  const totalRounds = roomState.roundTrackIds.length;

  // Persistent native HTML5 <audio> element (never unmounted across ready -> listening)
  // Triggered synchronously inside user tap so iOS Safari NEVER rejects playback or fails WebAudio decode!
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const retryCountRef = useRef(0);
  const listeningDoneRef = useRef(false);

  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioStartedAt, setAudioStartedAt] = useState<number | null>(null);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioCurrentSec, setAudioCurrentSec] = useState(0);
  const [audioDurationSec, setAudioDurationSec] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [listenRemaining, setListenRemaining] = useState<number>(settings.listenSeconds);

  // Voice recording state
  const recorderRef = useRef<VoiceClipRecorder | null>(null);
  const stoppingRecordRef = useRef(false);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [powerLevel, setPowerLevel] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);
  const [uploadingClip, setUploadingClip] = useState(false);
  const [pendingUpload, setPendingUpload] = useState<RecordedVoiceResult | null>(null);

  // Guessing countdown display
  const [describeRemaining, setDescribeRemaining] = useState<number>(settings.describeLimitSeconds);

  const stopOriginalAudio = useCallback(() => {
    const el = audioElRef.current;
    if (!el) return;
    el.pause();
    el.removeAttribute("src");
    el.load();
    setAudioPlaying(false);
    setAudioProgress(0);
    setAudioCurrentSec(0);
  }, []);

  // Ensure audio stops whenever we leave `listening` phase
  useEffect(() => {
    if (status !== "playing" || roundPhase !== "listening") {
      stopOriginalAudio();
      listeningDoneRef.current = false;
      setAudioStartedAt(null);
      setAudioError(null);
      setListenRemaining(settings.listenSeconds);
    }
  }, [status, roundPhase, settings.listenSeconds, stopOriginalAudio]);

  // Cancel any active recorder on unmount or phase reset
  useEffect(() => {
    return () => {
      recorderRef.current?.cancel();
      recorderRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (roundPhase !== "ready_to_record" && roundPhase !== "recording_voice") {
      recorderRef.current?.cancel();
      recorderRef.current = null;
      stoppingRecordRef.current = false;
      setPendingUpload(null);
      setRecordError(null);
      setUploadingClip(false);
      setRecordElapsedSec(0);
      setPowerLevel(0);
    }
  }, [roundPhase, currentRound]);

  // Listening countdown (only starts counting once audio actually emits `playing`)
  useEffect(() => {
    if (status !== "playing" || roundPhase !== "listening") return;
    if (settings.listenSeconds <= 0) return; // Full track once handled by `onEnded`
    if (!audioStartedAt) {
      setListenRemaining(settings.listenSeconds);
      return;
    }

    const tick = () => {
      const elapsed = (Date.now() - audioStartedAt) / 1000;
      const left = Math.max(0, settings.listenSeconds - elapsed);
      setListenRemaining(left);
      if (left <= 0 && !listeningDoneRef.current) {
        listeningDoneRef.current = true;
        stopOriginalAudio();
        onFinishListening();
      }
    };

    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [
    status,
    roundPhase,
    settings.listenSeconds,
    audioStartedAt,
    stopOriginalAudio,
    onFinishListening,
  ]);

  // Guessing countdown display
  useEffect(() => {
    if (status !== "playing" || roundPhase !== "guessing" || settings.describeLimitSeconds <= 0) {
      setDescribeRemaining(settings.describeLimitSeconds);
      return;
    }
    const startedAt = roomState.describeStartedAt ?? Date.now();
    const tick = () => {
      const elapsed = (Date.now() - startedAt) / 1000;
      setDescribeRemaining(Math.max(0, Math.ceil(settings.describeLimitSeconds - elapsed)));
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [status, roundPhase, settings.describeLimitSeconds, roomState.describeStartedAt]);

  // Synchronously kick off native <audio> playback inside the user's button tap (iOS Safari safe!)
  const startAudioElementNow = useCallback(
    (attempt = 0) => {
      const el = audioElRef.current;
      if (!el || !currentTrack) return;
      retryCountRef.current = attempt;
      setAudioError(null);
      setAudioPlaying(false);
      setAudioProgress(0);
      setAudioCurrentSec(0);
      setAudioDurationSec(currentTrack.duration_seconds ?? 15);

      el.pause();
      el.loop = settings.listenSeconds > 0;
      el.src = withRetryParam(currentTrack.publicUrl, attempt);
      el.currentTime = 0;
      const p = el.play();
      if (p) {
        p.catch(() => {
          setAudioError("浏览器暂停了播放，请点下方按钮手动开始播放");
        });
      }
    },
    [currentTrack, settings.listenSeconds]
  );

  const handleBeginListeningClick = () => {
    if (!currentTrack) return;
    listeningDoneRef.current = false;
    setAudioStartedAt(null);
    startAudioElementNow(0);
    onBeginListening();
  };

  const handleManualFinishListening = () => {
    if (listeningDoneRef.current) return;
    listeningDoneRef.current = true;
    stopOriginalAudio();
    onFinishListening();
  };

  // Upload helper (with retry preserving the recorded blob!)
  const performClipUpload = useCallback(
    async (recorded: RecordedVoiceResult) => {
      setUploadingClip(true);
      setRecordError(null);
      try {
        const clip = await uploadVoiceClip({
          roomCode: code,
          roundNumber: currentRound,
          blob: recorded.blob,
          durationSeconds: recorded.durationSeconds,
          ext: recorded.ext,
          mimeType: recorded.mimeType,
        });
        setPendingUpload(null);
        setUploadingClip(false);
        onSubmitVoiceClip(clip);
      } catch (err) {
        setPendingUpload(recorded);
        setUploadingClip(false);
        setRecordError(
          err instanceof Error
            ? `${err.message}（录音已安全暂存，点下方按钮重试发送即可）`
            : "上传传音失败，录音已暂存，请点击重试发送"
        );
      }
    },
    [code, currentRound, onSubmitVoiceClip]
  );

  const handleStopAndSendRecording = useCallback(async () => {
    if (stoppingRecordRef.current) return;
    const rec = recorderRef.current;
    if (!rec) return;

    stoppingRecordRef.current = true;
    setRecordError(null);
    try {
      const recorded = await rec.stop();
      recorderRef.current = null;
      await performClipUpload(recorded);
    } catch (err) {
      recorderRef.current = null;
      stoppingRecordRef.current = false;
      setRecordError(err instanceof Error ? err.message : "录音生成失败，请重试");
    }
  }, [performClipUpload]);

  const handleStartRecording = async () => {
    setRecordError(null);
    setPendingUpload(null);
    stoppingRecordRef.current = false;
    setRecordElapsedSec(0);
    setPowerLevel(0);

    const rec = new VoiceClipRecorder();
    recorderRef.current = rec;

    try {
      await rec.start({
        onProcess: (level, durationMs) => {
          setPowerLevel(level);
          const sec = durationMs / 1000;
          setRecordElapsedSec(sec);
          if (sec >= settings.recordMaxSeconds && !stoppingRecordRef.current) {
            void handleStopAndSendRecording();
          }
        },
      });
      onBeginRecording();
    } catch (err) {
      recorderRef.current = null;
      setRecordError(err instanceof Error ? err.message : "无法开启麦克风");
    }
  };

  const tapeColorMap = new Map(roomState.poolTapes.map((t) => [t.label, t.color]));
  const sentClip = roomState.voiceClips?.[currentRound];
  const recordRemaining = Math.max(0, settings.recordMaxSeconds - recordElapsedSec);

  return (
    <div className="space-y-5">
      {/* Persistent native HTML5 audio element for iOS Safari + Android Chrome reliability */}
      <audio
        ref={audioElRef}
        playsInline
        preload="metadata"
        className="hidden"
        onPlaying={() => {
          setAudioPlaying(true);
          setAudioError(null);
          setAudioStartedAt((prev) => prev ?? Date.now());
        }}
        onPause={() => setAudioPlaying(false)}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          setAudioCurrentSec(el.currentTime || 0);
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setAudioDurationSec(el.duration);
            setAudioProgress(Math.min(1, el.currentTime / el.duration));
          }
        }}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setAudioDurationSec(el.duration);
          }
        }}
        onEnded={() => {
          if (settings.listenSeconds === 0 && roundPhase === "listening" && !listeningDoneRef.current) {
            listeningDoneRef.current = true;
            stopOriginalAudio();
            onFinishListening();
          }
        }}
        onError={() => {
          if (roundPhase !== "listening" || !currentTrack) return;
          if (retryCountRef.current < 2) {
            startAudioElementNow(retryCountRef.current + 1);
          } else {
            setAudioPlaying(false);
            setAudioError("网络波动导致原声加载受阻，请点“重试播放”重新加载");
          }
        }}
      />

      {/* Main Transmitter Tape Deck */}
      <div className="console-deck rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#2A221B]/15 pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#2A221B] bg-[#E85D2A] px-2.5 py-0.5 text-xs font-black text-white">
              <Mic className="h-3.5 w-3.5" />
              你的身份：传声员
            </span>
            <h2 className="mt-2 text-xl font-black text-[#221C17] sm:text-2xl">
              {status === "final_review"
                ? "全曲传音完毕 · 等待调音师终审开奖"
                : `第 ${currentRound} / ${totalRounds} 轮原声与传音台`}
            </h2>
          </div>

          <div className="rounded-xl border-2 border-[#2A221B] bg-[#FFFDF8] px-3.5 py-2 text-right font-mono">
            <p className="text-[10px] font-bold tracking-wider text-[#685B4E] uppercase">
              STEP
            </p>
            <p className="text-sm font-black text-[#221C17]">
              {status === "final_review"
                ? "等待开奖"
                : roundPhase === "ready_to_listen"
                  ? "1/3 待听原声"
                  : roundPhase === "listening"
                    ? "1/3 盲听原声中"
                    : roundPhase === "ready_to_record"
                      ? "2/3 待录传音"
                      : roundPhase === "recording_voice"
                        ? "2/3 录制传音中"
                        : "3/3 调音师排号中"}
            </p>
          </div>
        </div>

        {/* Phase-specific Console Body */}
        {status === "final_review" ? (
          <div className="mt-5 rounded-xl border-2 border-[#2A221B] bg-[#FFFDF8] p-5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#2A221B] bg-[#2A8C82] text-white">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h3 className="mt-3 text-lg font-black text-[#221C17]">
              {totalRounds} 轮原声已全部听完并传音完毕！
            </h3>
            <p className="mt-1.5 text-sm text-[#685B4E]">
              调音师正在靠便签做最后一次顺序微调，等对方点“锁定开奖”后，就能一起逐轮对比你的传音和真实原声！
            </p>
          </div>
        ) : roundPhase === "ready_to_listen" ? (
          <div className="mt-5 rounded-xl border-2 border-[#2A221B] bg-[#FFFDF8] p-6 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[#2A221B] bg-[#FAF5EB] shadow-[3px_3px_0px_#2A221B]">
              <Disc3 className="h-9 w-9 text-[#E85D2A]" />
            </div>
            <h3 className="mt-4 text-lg font-black text-[#221C17]">
              第 {currentRound} 号保密磁带已就位
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[#685B4E]">
              {settings.listenSeconds > 0
                ? `点击下方按钮后，你将有 ${settings.listenSeconds} 秒盲听这段原声，时间到自动封存不可重听；随后即可录制你的传音发给调音师！`
                : "点击下方按钮后，原声将完整播放一遍并封存；随后即可录制你的传音发给调音师！"}
            </p>
            <button
              type="button"
              onClick={handleBeginListeningClick}
              disabled={!currentTrack}
              className="console-btn mt-5 inline-flex items-center gap-2 rounded-xl bg-[#E85D2A] px-7 py-3.5 text-base font-black text-white"
            >
              <Play className="h-5 w-5 fill-current" />
              开始听第 {currentRound} 段原声
              {settings.listenSeconds > 0 ? ` (${settings.listenSeconds}s)` : ""}
            </button>
          </div>
        ) : roundPhase === "listening" ? (
          <div className="mt-5 space-y-4">
            {/* Countdown Banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#2A221B] bg-[#221C17] px-4 py-3 text-[#FFFDF8]">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E85D2A]">
                  <Volume2 className="h-5 w-5 text-white" />
                </span>
                <div>
                  <p className="text-sm font-black">正在盲听第 {currentRound} 段原声</p>
                  <p className="text-xs text-[#D6C9B8]">
                    专心记下节奏、乐器感与起伏，听完立刻进入限时录传音！
                  </p>
                </div>
              </div>

              {settings.listenSeconds > 0 && (
                <div className="rounded-lg border border-white/25 bg-white/10 px-3 py-1 font-mono text-2xl font-black text-[#F6C85F]">
                  {audioStartedAt ? `${listenRemaining.toFixed(1)}s` : "缓冲中..."}
                </div>
              )}
            </div>

            {/* Native iOS-Safe Retro Cassette Deck Visual */}
            <div className="rounded-xl border-2 border-[#2A221B] bg-[#FFFDF8] p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#2A221B] bg-[#E85D2A] text-white">
                  <Disc3 className={`h-6 w-6 ${audioPlaying ? "animate-reel" : ""}`} />
                </div>

                {/* Progress Waveform Bars */}
                <div className="flex h-14 flex-1 items-end gap-1 rounded-lg border border-[#2A221B]/20 bg-[#FAF5EB] px-3 py-2">
                  {WAVE_BAR_HEIGHTS.map((h, i) => {
                    const barPos = (i + 1) / WAVE_BAR_HEIGHTS.length;
                    const passed = barPos <= audioProgress;
                    return (
                      <div
                        key={i}
                        className={`flex-1 rounded-full transition-all duration-150 ${
                          audioPlaying ? "eq-bar" : ""
                        }`}
                        style={{
                          height: `${h}%`,
                          animationDelay: `${(i % 5) * 0.11}s`,
                          backgroundColor: passed ? "#E85D2A" : "#CBBBA3",
                        }}
                      />
                    );
                  })}
                </div>

                <div className="hidden shrink-0 flex-col items-end font-mono text-xs font-bold text-[#685B4E] sm:flex">
                  <span className="text-[#221C17]">{audioCurrentSec.toFixed(1)}s</span>
                  <span className="text-[11px] opacity-75">
                    / {audioDurationSec > 0 ? `${audioDurationSec.toFixed(1)}s` : "--"}
                  </span>
                </div>
              </div>

              {!audioPlaying && !audioError && (
                <div className="mt-2.5 flex items-center justify-between text-xs font-medium text-[#685B4E]">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E85D2A]" />
                    正在缓冲原声音轨（就绪后才开始倒计时）...
                  </span>
                  <button
                    type="button"
                    onClick={() => startAudioElementNow(retryCountRef.current + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2A221B]/30 bg-[#FAF5EB] px-2.5 py-1 text-xs font-bold text-[#221C17]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    点此手动播放
                  </button>
                </div>
              )}

              {audioError && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E85D2A]/50 bg-[#FDF0EA] px-3 py-2 text-xs font-bold text-[#9E3512]">
                  <span className="flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    {audioError}
                  </span>
                  <button
                    type="button"
                    onClick={() => startAudioElementNow(retryCountRef.current + 1)}
                    className="console-btn inline-flex items-center gap-1 rounded-lg bg-[#E85D2A] px-3 py-1 text-xs font-black text-white"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    重试播放
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={handleManualFinishListening}
                className="console-btn inline-flex items-center gap-2 rounded-xl bg-[#2A8C82] px-6 py-3 text-sm font-black text-white"
              >
                <Mic className="h-4 w-4" />
                {settings.voiceMode === "recorded"
                  ? "我记住了！停播并进入录传音"
                  : "我记住了！停播并开始复述"}
              </button>
            </div>
          </div>
        ) : roundPhase === "ready_to_record" || roundPhase === "recording_voice" ? (
          <div className="mt-5 space-y-4">
            {/* Sealed Original Notice */}
            <div className="flex items-center justify-between rounded-xl border border-dashed border-[#2A221B]/35 bg-[#EFE6D5] px-3.5 py-2.5 text-xs font-bold text-[#685B4E]">
              <span className="flex items-center gap-1.5">
                <Lock className="h-4 w-4 text-[#E85D2A]" />
                第 {currentRound} 号原声磁带已封存（严格记忆模式，不可重听）
              </span>
              <span className="font-mono text-[#221C17]">单轮仅限 1 次传音</span>
            </div>

            {pendingUpload ? (
              /* Upload failed retry card - never lose recorded voice! */
              <div className="rounded-xl border-2 border-[#E85D2A] bg-[#FFFDF8] p-5 text-center space-y-3">
                <ShieldAlert className="mx-auto h-9 w-9 text-[#E85D2A]" />
                <h3 className="text-base font-black text-[#221C17]">
                  传音已录好（{pendingUpload.durationSeconds.toFixed(1)}s），但网络抖动未能送达
                </h3>
                {recordError && <p className="text-xs font-bold text-[#9E3512]">{recordError}</p>}
                <button
                  type="button"
                  disabled={uploadingClip}
                  onClick={() => void performClipUpload(pendingUpload)}
                  className="console-btn inline-flex items-center gap-2 rounded-xl bg-[#E85D2A] px-6 py-3 text-sm font-black text-white"
                >
                  {uploadingClip ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  重试发送传音给调音师
                </button>
              </div>
            ) : uploadingClip ? (
              <div className="rounded-xl border-2 border-[#2A221B] bg-[#FFFDF8] p-6 text-center">
                <Loader2 className="mx-auto h-9 w-9 animate-spin text-[#E85D2A]" />
                <h3 className="mt-3 text-base font-black text-[#221C17]">
                  正在压制 MP3 传音磁带并发送给调音师...
                </h3>
                <p className="mt-1 text-xs text-[#685B4E]">请稍候片刻，马上送达！</p>
              </div>
            ) : roundPhase === "ready_to_record" ? (
              <div className="rounded-xl border-2 border-[#2A221B] bg-[#FFFDF8] p-6 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#2A221B] bg-[#FDF0EA] text-[#E85D2A]">
                  <Mic className="h-8 w-8" />
                </div>
                <h3 className="mt-3 text-lg font-black text-[#221C17]">
                  准备好就开始录制第 {currentRound} 轮传音！
                </h3>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#685B4E]">
                  点击开始后将自动录制最多 <strong>{settings.recordMaxSeconds} 秒</strong>（双手可自由拍手、打响指、哼唱或描述），说完了可提前点结束发送。
                  <strong className="text-[#C83E1D]">每轮只有 1 次传音机会，录完直接发出</strong>，开奖时将和真实原声同台对比！
                </p>

                {recordError && (
                  <div className="mx-auto mt-3 max-w-md rounded-lg border border-[#E85D2A]/50 bg-[#FDF0EA] px-3 py-2 text-xs font-bold text-[#9E3512]">
                    {recordError}
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleStartRecording()}
                    className="console-btn inline-flex items-center gap-2 rounded-xl bg-[#E85D2A] px-7 py-3.5 text-base font-black text-white"
                  >
                    <Mic className="h-5 w-5" />
                    开始录制传音（最长 {settings.recordMaxSeconds}s）
                  </button>
                </div>

                {recordError && (
                  <button
                    type="button"
                    onClick={onSwitchToExternalVoice}
                    className="mt-3 text-xs font-bold text-[#685B4E] underline hover:text-[#221C17]"
                  >
                    如果设备没有麦克风，点此切换外部语音模式继续本轮
                  </button>
                )}
              </div>
            ) : (
              /* Actively Recording */
              <div className="rounded-xl border-2 border-[#E85D2A] bg-[#FFFDF8] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#2A221B] bg-[#221C17] px-4 py-3 text-white">
                  <div className="flex items-center gap-2.5">
                    <span className="h-3.5 w-3.5 rounded-full bg-[#FF4B2B] animate-ping" />
                    <div>
                      <p className="text-sm font-black">REC 正在录制第 {currentRound} 轮传音</p>
                      <p className="text-xs text-[#D6C9B8]">
                        双手解放，尽情哼唱、拍手或形容节奏！时间到自动截断发送
                      </p>
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/25 bg-white/10 px-3 py-1 font-mono text-2xl font-black text-[#FF8A65]">
                    {recordRemaining.toFixed(1)}s
                  </div>
                </div>

                {/* Live Analog VU Meter driven by recorder-core powerLevel */}
                <div className="flex h-16 items-end justify-center gap-1.5 rounded-xl border-2 border-[#2A221B]/20 bg-[#FAF5EB] px-4 py-3">
                  {Array.from({ length: 18 }).map((_, idx) => {
                    const centerDist = Math.abs(idx - 8.5) / 8.5;
                    const energy = Math.max(12, Math.min(100, powerLevel * (1.25 - centerDist * 0.55) + 12));
                    const isHot = idx >= 13 && powerLevel > 65;
                    return (
                      <div
                        key={idx}
                        className="flex-1 rounded-full transition-all duration-75"
                        style={{
                          height: `${Math.round(energy)}%`,
                          backgroundColor: isHot ? "#E85D2A" : "#2A8C82",
                        }}
                      />
                    );
                  })}
                </div>

                <div className="flex justify-center">
                  <button
                    type="button"
                    disabled={recordElapsedSec < 0.4}
                    onClick={() => void handleStopAndSendRecording()}
                    className="console-btn inline-flex items-center gap-2 rounded-xl bg-[#221C17] px-7 py-3.5 text-base font-black text-white"
                  >
                    <Square className="h-4 w-4 fill-current text-[#E85D2A]" />
                    结束录制并发送给调音师（已录 {recordElapsedSec.toFixed(1)}s）
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Guessing phase: waiting for Tuner */
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border-2 border-[#2A221B] bg-[#FFFDF8] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#2A221B] bg-[#2A8C82] text-white">
                    <Radio className="h-6 w-6 animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-[#221C17]">
                      {sentClip
                        ? `第 ${currentRound} 轮传音已送达（${sentClip.durationSeconds.toFixed(1)}s）！`
                        : "现在请通过外部语音复述给调音师！"}
                    </h3>
                    <p className="text-xs font-medium text-[#685B4E]">
                      {sentClip
                        ? "调音师正在反复品鉴你的传音磁带并排号，你可以在下方围观对方的匿名排号进度。"
                        : "等待调音师为当前序号选好磁带并点击确认进入下一轮。"}
                    </p>
                  </div>
                </div>

                {settings.describeLimitSeconds > 0 && (
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-xl border-2 border-[#2A221B] px-3 py-1.5 font-mono text-lg font-black ${
                      describeRemaining <= 10
                        ? "bg-[#E85D2A] text-white animate-pulse"
                        : "bg-[#F3E2BA] text-[#221C17]"
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    {formatDurationMMSS(describeRemaining)}
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between rounded-lg border border-dashed border-[#2A221B]/35 bg-[#EFE6D5] px-3.5 py-2.5 text-xs font-bold text-[#685B4E]">
                <span className="flex items-center gap-1.5">
                  <Lock className="h-4 w-4 text-[#E85D2A]" />
                  第 {currentRound} 号原声磁带已封存
                </span>
                <span className="hidden sm:inline">
                  等待调音师确认 #{String(currentRound).padStart(2, "0")} 排号...
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Read-only Live Board of Tuner's Slots */}
      <div className="console-card rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-black text-[#221C17]">
            <Headphones className="h-4 w-4 text-[#2A8C82]" />
            调音师实时排号进度（匿名视角）
          </h3>
          <span className="font-mono text-xs font-bold text-[#685B4E]">
            已排 {slots.filter(Boolean).length} / {totalRounds}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {slots.map((label, idx) => {
            const roundNum = idx + 1;
            const isCurrent = status === "playing" && roundNum === currentRound;
            const isFuture = status === "playing" && roundNum > currentRound;
            const color = label ? tapeColorMap.get(label) ?? "#2A8C82" : undefined;

            return (
              <div
                key={roundNum}
                className={`rounded-xl border-2 p-2.5 transition ${
                  isCurrent
                    ? "border-[#E85D2A] bg-[#FDF0EA]"
                    : isFuture
                      ? "border-[#2A221B]/20 bg-[#F4ECE0] opacity-55"
                      : "border-[#2A221B] bg-[#FFFDF8]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-black text-[#685B4E]">
                    #{String(roundNum).padStart(2, "0")}
                  </span>
                  {isCurrent && (
                    <span className="rounded bg-[#E85D2A] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      本轮
                    </span>
                  )}
                </div>
                <div className="mt-2">
                  {label ? (
                    <span
                      className="inline-flex w-full items-center justify-center rounded-lg border border-[#2A221B] py-1 font-mono text-xs font-black text-white"
                      style={{ backgroundColor: color }}
                    >
                      TAPE {label}
                    </span>
                  ) : (
                    <span className="inline-flex w-full items-center justify-center rounded-lg border border-dashed border-[#2A221B]/30 py-1 text-xs font-medium text-[#9A8B7A]">
                      {isFuture ? "未解锁" : "挑选磁带中"}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
