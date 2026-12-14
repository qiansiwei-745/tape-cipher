"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Disc3,
  Headphones,
  Lock,
  Mic,
  MicOff,
  Play,
  Radio,
} from "lucide-react";
import { WaveformPlayer } from "./WaveformPlayer";
import { formatDurationMMSS } from "@/lib/game-engine";
import type { RoomState, TrackWithUrl } from "@/lib/types";

interface TransmitterViewProps {
  roomState: RoomState;
  currentTrack: TrackWithUrl | undefined;
  onBeginListening: () => void;
  onFinishListening: () => void;
}

export function TransmitterView({
  roomState,
  currentTrack,
  onBeginListening,
  onFinishListening,
}: TransmitterViewProps) {
  const { currentRound, roundPhase, settings, slots, status } = roomState;
  const totalRounds = roomState.roundTrackIds.length;
  const [listenRemaining, setListenRemaining] = useState<number>(settings.listenSeconds);
  const [audioStartedAt, setAudioStartedAt] = useState<number | null>(null);
  const [describeRemaining, setDescribeRemaining] = useState<number>(settings.describeLimitSeconds);
  const finishedRef = useRef(false);

  // Preload current round audio silently while waiting on ready_to_listen so playback is instant
  useEffect(() => {
    if (status !== "playing" || !currentTrack?.publicUrl) return;
    const preloader = new Audio();
    preloader.preload = "auto";
    preloader.crossOrigin = "anonymous";
    preloader.src = currentTrack.publicUrl;
    preloader.load();
    return () => {
      preloader.src = "";
    };
  }, [status, currentTrack?.publicUrl]);

  // Strict countdown timer for fixed listening window (starts only after audio actually starts playing!)
  useEffect(() => {
    if (status !== "playing" || roundPhase !== "listening") {
      finishedRef.current = false;
      setAudioStartedAt(null);
      setListenRemaining(settings.listenSeconds);
      return;
    }

    if (settings.listenSeconds <= 0) {
      // 0 = full track once, handled by WaveformPlayer onEnded
      return;
    }

    if (!audioStartedAt) {
      setListenRemaining(settings.listenSeconds);
      return;
    }

    const tick = () => {
      const elapsed = (Date.now() - audioStartedAt) / 1000;
      const left = Math.max(0, settings.listenSeconds - elapsed);
      setListenRemaining(left);
      if (left <= 0 && !finishedRef.current) {
        finishedRef.current = true;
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
    onFinishListening,
  ]);

  // Display countdown for optional describe phase limit
  useEffect(() => {
    if (status !== "playing" || roundPhase !== "describing" || settings.describeLimitSeconds <= 0) {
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

  const tapeColorMap = new Map(roomState.poolTapes.map((t) => [t.label, t.color]));

  return (
    <div className="space-y-5">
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
                ? "全曲复述完毕 · 等待调音师终审开奖"
                : `第 ${currentRound} / ${totalRounds} 轮原声磁带`}
            </h2>
          </div>

          <div className="rounded-xl border-2 border-[#2A221B] bg-[#FFFDF8] px-3.5 py-2 text-right font-mono">
            <p className="text-[10px] font-bold tracking-wider text-[#685B4E] uppercase">
              CURRENT PHASE
            </p>
            <p className="text-sm font-black text-[#221C17]">
              {status === "final_review"
                ? "终审沟通中"
                : roundPhase === "ready_to_listen"
                  ? "等待播音"
                  : roundPhase === "listening"
                    ? "闭麦盲听中"
                    : "开麦复述中"}
            </p>
          </div>
        </div>

        {/* Phase-specific Body */}
        {status === "final_review" ? (
          <div className="mt-5 rounded-xl border-2 border-[#2A221B] bg-[#FFFDF8] p-5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#2A221B] bg-[#2A8C82] text-white">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h3 className="mt-3 text-lg font-black text-[#221C17]">
              {totalRounds} 盘原声已全部听完并复述完毕！
            </h3>
            <p className="mt-1.5 text-sm text-[#685B4E]">
              调音师正在做最后一次顺序核对与微调，你现在可以继续语音帮对方回忆细节。等调音师点“提交开奖”后就会一起翻牌！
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
                ? `点击下方按钮后，你将有 ${settings.listenSeconds} 秒时间专心盲听这段原声；播放期间你的麦克风会自动闭麦，时间到自动停播且本轮不能重听！`
                : "点击下方按钮后，原声将完整播放一遍；播放期间你的麦克风会自动闭麦，播完锁定不能重听！"}
            </p>
            <button
              type="button"
              onClick={onBeginListening}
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
            {/* Auto-mute & Countdown banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#2A221B] bg-[#221C17] px-4 py-3 text-[#FFFDF8]">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E85D2A]">
                  <MicOff className="h-4 w-4 text-white" />
                </span>
                <div>
                  <p className="text-sm font-black">正在盲听原声 · 麦克风已自动闭麦</p>
                  <p className="text-xs text-[#D6C9B8]">
                    用心记下节奏、乐器感、高低起伏，待会儿靠嘴复述给搭档！
                  </p>
                </div>
              </div>

              {settings.listenSeconds > 0 && (
                <div className="rounded-lg border border-white/25 bg-white/10 px-3 py-1 font-mono text-2xl font-black text-[#F6C85F]">
                  {audioStartedAt ? `${listenRemaining.toFixed(1)}s` : "缓冲中..."}
                </div>
              )}
            </div>

            {currentTrack && (
              <WaveformPlayer
                key={`round-${currentRound}-${currentTrack.id}`}
                url={currentTrack.publicUrl}
                accentColor="#E85D2A"
                autoPlay={true}
                loop={settings.listenSeconds > 0}
                lockedControls={true}
                onPlaybackStart={() => setAudioStartedAt(Date.now())}
                onEnded={settings.listenSeconds === 0 ? onFinishListening : undefined}
              />
            )}

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={onFinishListening}
                className="console-btn inline-flex items-center gap-2 rounded-xl bg-[#2A8C82] px-6 py-3 text-sm font-black text-white"
              >
                <Radio className="h-4 w-4" />
                我记住了！立即停播并开麦复述
              </button>
            </div>
          </div>
        ) : (
          /* Describing phase: original audio is UNMOUNTED and locked */
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border-2 border-[#2A221B] bg-[#FFFDF8] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#2A221B] bg-[#2A8C82] text-white">
                    <Radio className="h-6 w-6 animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-[#221C17]">
                      现在开麦！把刚才的声音复述给调音师
                    </h3>
                    <p className="text-xs font-medium text-[#685B4E]">
                      可以哼唱节奏、模仿音色、形容听感，也可以回答调音师的追问。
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

              {/* Sealed cassette lock notice */}
              <div className="mt-4 flex items-center justify-between rounded-lg border border-dashed border-[#2A221B]/35 bg-[#EFE6D5] px-3.5 py-2.5 text-xs font-bold text-[#685B4E]">
                <span className="flex items-center gap-1.5">
                  <Lock className="h-4 w-4 text-[#E85D2A]" />
                  第 {currentRound} 号原声磁带已封存（严格记忆模式，本轮不可重听）
                </span>
                <span className="hidden sm:inline">等待调音师确认 #{String(currentRound).padStart(2, "0")} 排号...</span>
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
