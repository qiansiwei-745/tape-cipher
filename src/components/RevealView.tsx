"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import {
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  StickyNote,
  Trophy,
  XCircle,
} from "lucide-react";
import { buildRevealSummary, formatDurationMMSS } from "@/lib/game-engine";
import type { RoomState, TrackWithUrl } from "@/lib/types";

interface RevealViewProps {
  roomState: RoomState;
  tracksById: Map<number, TrackWithUrl>;
  audioPreview: {
    activeKey: string | null;
    isPlaying: boolean;
    togglePlay: (key: string, url: string) => void;
    stop: () => void;
  };
  onAdvanceReveal: (revealAll?: boolean) => void;
  onRematch: (swapRoles: boolean) => void;
}

export function RevealView({
  roomState,
  tracksById,
  audioPreview,
  onAdvanceReveal,
  onRematch,
}: RevealViewProps) {
  const summary = useMemo(
    () => buildRevealSummary(roomState, tracksById),
    [roomState, tracksById]
  );

  const [autoFlipping, setAutoFlipping] = useState(true);
  const confettiFiredRef = useRef(false);
  const isFinished = roomState.revealIndex >= summary.totalCount;

  // Auto-flip step by step for suspenseful shared reveal (can be paused or skipped anytime)
  useEffect(() => {
    if (!autoFlipping || isFinished) return;
    const delay = roomState.revealIndex === 0 ? 700 : 1200;
    const timer = setTimeout(() => {
      onAdvanceReveal(false);
    }, delay);
    return () => clearTimeout(timer);
  }, [autoFlipping, isFinished, roomState.revealIndex, onAdvanceReveal]);

  // Fire confetti on full reveal for great scores
  useEffect(() => {
    if (isFinished && !confettiFiredRef.current) {
      confettiFiredRef.current = true;
      if (summary.totalCount > 0 && summary.correctCount / summary.totalCount >= 0.5) {
        confetti({
          particleCount: 85,
          spread: 72,
          origin: { y: 0.6 },
          colors: ["#E85D2A", "#2A8C82", "#D99B26", "#C84B6E", "#FFFDF8"],
        });
      }
    }
  }, [isFinished, summary.correctCount, summary.totalCount]);

  const revealedItems = summary.items.slice(0, roomState.revealIndex);
  const revealedCorrectSoFar = revealedItems.filter((i) => i.isCorrect).length;

  return (
    <div className="space-y-5">
      {/* Scoreboard Header */}
      <div className="console-deck rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#2A221B] bg-[#D99B26] px-2.5 py-0.5 text-xs font-black text-[#221C17]">
              <Trophy className="h-3.5 w-3.5" />
              {isFinished ? "开奖完成 · 默契总评" : "正在逐轮翻牌开奖..."}
            </span>

            <h2 className="mt-2 text-2xl font-black text-[#221C17] sm:text-3xl">
              {isFinished ? summary.rankTitle : `已揭晓 ${roomState.revealIndex} / ${summary.totalCount} 轮`}
            </h2>
            <p className="mt-1 text-sm font-medium text-[#685B4E]">
              {isFinished
                ? summary.rankSubtitle
                : "每翻开一轮，就能看到正确原声真名、调音师的选择和当时写下的便签！"}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="console-card-sm rounded-2xl px-5 py-3 text-center">
              <p className="text-[11px] font-bold text-[#685B4E]">
                {isFinished ? "最终命中" : "当前命中"}
              </p>
              <p className="font-mono text-3xl font-black text-[#E85D2A]">
                {isFinished ? summary.correctCount : revealedCorrectSoFar}
                <span className="text-lg text-[#685B4E]"> / {summary.totalCount}</span>
              </p>
            </div>

            <div className="console-card-sm rounded-2xl px-4 py-3 text-center">
              <p className="flex items-center justify-center gap-1 text-[11px] font-bold text-[#685B4E]">
                <Clock className="h-3 w-3" />
                整局用时
              </p>
              <p className="font-mono text-2xl font-black text-[#221C17]">
                {formatDurationMMSS(summary.elapsedSeconds)}
              </p>
            </div>
          </div>
        </div>

        {/* Reveal Controls */}
        {!isFinished && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t-2 border-[#2A221B]/10 pt-4">
            <button
              type="button"
              onClick={() => {
                setAutoFlipping(false);
                onAdvanceReveal(false);
              }}
              className="console-btn inline-flex items-center gap-1.5 rounded-xl bg-[#E85D2A] px-4 py-2 text-sm font-black text-white"
            >
              <Sparkles className="h-4 w-4" />
              翻开第 {roomState.revealIndex + 1} 轮
            </button>

            <button
              type="button"
              onClick={() => setAutoFlipping((v) => !v)}
              className="console-btn inline-flex items-center gap-1.5 rounded-xl bg-[#FFFDF8] px-3.5 py-2 text-xs font-bold text-[#221C17]"
            >
              {autoFlipping ? "暂停自动翻牌" : "继续自动翻牌"}
            </button>

            <button
              type="button"
              onClick={() => {
                setAutoFlipping(false);
                onAdvanceReveal(true);
              }}
              className="console-btn inline-flex items-center gap-1.5 rounded-xl bg-[#221C17] px-4 py-2 text-xs font-bold text-white"
            >
              <FastForward className="h-3.5 w-3.5" />
              跳过动画 · 直接看全部
            </button>
          </div>
        )}
      </div>

      {/* Round-by-Round Comparison Cards */}
      <div className="space-y-3">
        {summary.items.map((item, idx) => {
          const isOpen = idx < roomState.revealIndex;
          if (!isOpen) {
            return (
              <div
                key={item.roundNumber}
                className="flex items-center justify-between rounded-xl border-2 border-dashed border-[#2A221B]/30 bg-[#EFE6D5]/70 px-4 py-3 text-sm font-bold text-[#8A7B6A]"
              >
                <span className="font-mono">#{String(item.roundNumber).padStart(2, "0")} 尚未翻牌</span>
                <span className="text-xs">TAPE {item.chosenLabel ?? "?"}</span>
              </div>
            );
          }

          const expectedKey = `reveal-exp-${item.roundNumber}`;
          const chosenKey = `reveal-chs-${item.roundNumber}`;
          const expPlaying = audioPreview.activeKey === expectedKey && audioPreview.isPlaying;
          const chsPlaying = audioPreview.activeKey === chosenKey && audioPreview.isPlaying;

          return (
            <div
              key={item.roundNumber}
              className={`animate-reveal-pop console-card-sm rounded-2xl p-4 ${
                item.isCorrect ? "bg-[#F3FBF9]" : "bg-[#FFF9F6]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2A221B]/10">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg border-2 border-[#2A221B] bg-[#221C17] px-2 py-0.5 font-mono text-xs font-black text-white">
                    #{String(item.roundNumber).padStart(2, "0")}
                  </span>
                  {item.isCorrect ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#2A8C82] px-2.5 py-0.5 text-xs font-black text-white">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      默契命中！
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E85D2A] px-2.5 py-0.5 text-xs font-black text-white">
                      <XCircle className="h-3.5 w-3.5" />
                      频道错位
                    </span>
                  )}
                </div>

                {item.memo && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[#2A221B]/35 bg-[#FAF5EB] px-2.5 py-1 text-xs font-bold text-[#5C4E41]">
                    <StickyNote className="h-3.5 w-3.5 text-[#D99B26]" />
                    调音师便签：“{item.memo}”
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* Expected Track */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#2A221B]/20 bg-[#FFFDF8] p-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#685B4E]">
                      正确原声（传声员所听）
                    </p>
                    <p className="mt-0.5 truncate text-sm font-black text-[#221C17]">
                      {item.expectedTrack?.title ?? "未知音频"}
                    </p>
                  </div>
                  {item.expectedTrack && (
                    <button
                      type="button"
                      onClick={() =>
                        audioPreview.togglePlay(expectedKey, item.expectedTrack!.publicUrl)
                      }
                      className="console-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2A8C82] text-white"
                      aria-label="回听正确原声"
                    >
                      {expPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4 translate-x-0.5" />
                      )}
                    </button>
                  )}
                </div>

                {/* Tuner's Pick */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#2A221B]/20 bg-[#FFFDF8] p-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-[11px] font-bold text-[#685B4E]">调音师排号</p>
                      {item.chosenLabel && (
                        <span
                          className="rounded px-1.5 py-0.2 font-mono text-[10px] font-black text-white"
                          style={{ backgroundColor: item.chosenColor }}
                        >
                          TAPE {item.chosenLabel}
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-0.5 truncate text-sm font-black ${
                        item.isCorrect ? "text-[#2A8C82]" : "text-[#C83E1D]"
                      }`}
                    >
                      {item.chosenTrack?.title ?? "未排入"}
                    </p>
                  </div>
                  {item.chosenTrack && (
                    <button
                      type="button"
                      onClick={() =>
                        audioPreview.togglePlay(chosenKey, item.chosenTrack!.publicUrl)
                      }
                      className="console-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
                      style={{ backgroundColor: item.chosenColor }}
                      aria-label="回听实选音频"
                    >
                      {chsPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4 translate-x-0.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Rematch Action Footer */}
      {isFinished && (
        <div className="console-card rounded-2xl p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-black text-[#221C17]">意犹未尽？再来一盘！</h3>
              <p className="text-xs text-[#685B4E]">
                一键互换“传声员 ↔ 调音师”角色，看看换对方模仿声音会不会更离谱。
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  audioPreview.stop();
                  onRematch(true);
                }}
                className="console-btn inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#E85D2A] px-5 py-3 text-sm font-black text-white sm:flex-none"
              >
                <ArrowLeftRight className="h-4 w-4" />
                一键互换角色再来一局
              </button>
              <button
                type="button"
                onClick={() => {
                  audioPreview.stop();
                  onRematch(false);
                }}
                className="console-btn inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#FFFDF8] px-4 py-3 text-sm font-bold text-[#221C17] sm:flex-none"
              >
                <RotateCcw className="h-4 w-4" />
                保持角色回大厅
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
