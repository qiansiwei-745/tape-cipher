"use client";

import { useEffect, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Disc3,
  GripVertical,
  Headphones,
  Lock,
  Mic,
  Pause,
  Play,
  Radio,
  Sparkles,
  StickyNote,
  Volume2,
  X,
} from "lucide-react";
import { CassetteCard } from "./CassetteCard";
import { formatDurationMMSS, maxEditableSlotIndex } from "@/lib/game-engine";
import type { PoolTape, RoomState, TrackWithUrl } from "@/lib/types";

interface TunerViewProps {
  roomState: RoomState;
  tracksById: Map<number, TrackWithUrl>;
  privateMemos: Record<string, string>;
  onMemoChange: (label: string, text: string) => void;
  audioPreview: {
    activeKey: string | null;
    isPlaying: boolean;
    progress: number;
    currentTime: number;
    duration: number;
    error: string | null;
    togglePlay: (key: string, url: string) => void;
    stop: () => void;
  };
  onAssignSlot: (label: string, slotIndex: number) => void;
  onSwapSlots: (idxA: number, idxB: number) => void;
  onClearSlot: (slotIndex: number) => void;
  onConfirmRound: (allowAutoFillOnTimeout?: boolean) => void;
  onSubmitFinal: () => void;
}

interface SlottedChipProps {
  slotIndex: number;
  tape: PoolTape;
  memo: string;
  onMemoChange: (text: string) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onClear: () => void;
  isSelected: boolean;
}

function SlottedTapeChip({
  slotIndex,
  tape,
  memo,
  onMemoChange,
  isPlaying,
  onTogglePlay,
  onClear,
  isSelected,
}: SlottedChipProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `slot-tape-${slotIndex}-${tape.label}`,
    data: { source: "slot", slotIndex, label: tape.label },
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.35 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-lg border-2 border-[#2A221B] bg-[#FFFDF8] p-2 transition ${
        isSelected ? "ring-2 ring-[#E85D2A]" : ""
      }`}
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          {...listeners}
          {...attributes}
          onClick={(e) => e.stopPropagation()}
          className="cursor-grab touch-none rounded p-0.5 text-[#685B4E] hover:bg-[#EFE6D5] active:cursor-grabbing"
          title="拖拽此磁带与其他槽位互换"
          aria-label={`拖拽磁带 ${tape.label}`}
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTogglePlay();
          }}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#2A221B] text-white"
          style={{ backgroundColor: isPlaying ? "#221C17" : tape.color }}
          aria-label={`试听磁带 ${tape.label}`}
        >
          {isPlaying ? (
            <Pause className="h-3.5 w-3.5" />
          ) : (
            <Play className="h-3.5 w-3.5 translate-x-0.5" />
          )}
        </button>

        <span
          className="rounded px-1.5 py-0.5 font-mono text-xs font-black text-white"
          style={{ backgroundColor: tape.color }}
        >
          TAPE {tape.label}
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClear();
          }}
          className="ml-auto rounded p-1 text-[#8A7B6A] hover:bg-[#FDF0EA] hover:text-[#E85D2A]"
          title="退回磁带架"
          aria-label={`移出磁带 ${tape.label}`}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Inline editable memo inside slot too */}
      <div
        className="mt-1.5 flex items-center gap-1 rounded border border-dashed border-[#2A221B]/25 bg-[#FAF5EB] px-1.5 py-0.5"
        onClick={(e) => e.stopPropagation()}
      >
        <StickyNote className="h-3 w-3 shrink-0 text-[#8A7B6A]" />
        <input
          type="text"
          value={memo}
          onChange={(e) => onMemoChange(e.target.value)}
          maxLength={32}
          placeholder="便签..."
          className="w-full bg-transparent text-[11px] font-medium text-[#221C17] placeholder:text-[#A49582] focus:outline-none"
        />
      </div>
    </div>
  );
}

interface SlotDropBoxProps {
  slotIndex: number;
  roundNumber: number;
  isCurrent: boolean;
  isLocked: boolean;
  tape: PoolTape | null;
  memo: string;
  onMemoChange: (text: string) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onClear: () => void;
  isSelectedSource: boolean;
  hasActiveSelection: boolean;
  onSlotClick: () => void;
}

function SlotDropBox({
  slotIndex,
  roundNumber,
  isCurrent,
  isLocked,
  tape,
  memo,
  onMemoChange,
  isPlaying,
  onTogglePlay,
  onClear,
  isSelectedSource,
  hasActiveSelection,
  onSlotClick,
}: SlotDropBoxProps) {
  const { isOver, setNodeRef } = useDroppable({
    id: `slot-${slotIndex}`,
    disabled: isLocked,
    data: { slotIndex },
  });

  return (
    <div
      ref={setNodeRef}
      onClick={() => {
        if (!isLocked) onSlotClick();
      }}
      className={`rounded-xl border-2 p-2.5 transition-all ${
        isLocked
          ? "border-[#2A221B]/20 bg-[#F3EBDD]/70 opacity-60 cursor-not-allowed"
          : isOver
            ? "border-[#E85D2A] bg-[#FDE8DC] scale-[1.02] shadow-[3px_3px_0px_#E85D2A]"
            : isCurrent
              ? "border-[#E85D2A] bg-[#FDF5EE] shadow-[3px_3px_0px_#E85D2A] cursor-pointer"
              : hasActiveSelection
                ? "border-[#2A8C82] bg-[#EDF7F6] hover:bg-[#DFF1EF] cursor-pointer"
                : "border-[#2A221B] bg-[#FAF5EB] hover:bg-[#F3EBD9] cursor-pointer"
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between">
        <span className="font-mono text-xs font-black text-[#221C17]">
          #{String(roundNumber).padStart(2, "0")}
        </span>
        {isCurrent ? (
          <span className="rounded bg-[#E85D2A] px-1.5 py-0.5 text-[10px] font-black text-white">
            本轮槽位
          </span>
        ) : isLocked ? (
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#8A7B6A]">
            <Lock className="h-3 w-3" />
            未解锁
          </span>
        ) : tape ? (
          <span className="text-[10px] font-bold text-[#2A8C82]">可换位</span>
        ) : (
          <span className="text-[10px] font-bold text-[#8A7B6A]">空槽</span>
        )}
      </div>

      {tape ? (
        <SlottedTapeChip
          slotIndex={slotIndex}
          tape={tape}
          memo={memo}
          onMemoChange={onMemoChange}
          isPlaying={isPlaying}
          onTogglePlay={onTogglePlay}
          onClear={onClear}
          isSelected={isSelectedSource}
        />
      ) : (
        <div
          className={`flex h-[62px] items-center justify-center rounded-lg border-2 border-dashed text-center text-xs font-bold ${
            isCurrent
              ? "border-[#E85D2A]/60 text-[#C0461B]"
              : "border-[#2A221B]/25 text-[#9A8B7A]"
          }`}
        >
          {isLocked
            ? `第 ${roundNumber} 轮解锁`
            : hasActiveSelection
              ? "点此放入磁带"
              : "拖入或点选磁带"}
        </div>
      )}
    </div>
  );
}

export function TunerView({
  roomState,
  tracksById,
  privateMemos,
  onMemoChange,
  audioPreview,
  onAssignSlot,
  onSwapSlots,
  onClearSlot,
  onConfirmRound,
  onSubmitFinal,
}: TunerViewProps) {
  const { currentRound, roundPhase, settings, slots, poolTapes, status } = roomState;
  const totalRounds = roomState.roundTrackIds.length;
  const maxEditable = maxEditableSlotIndex(roomState);

  const [selectedTapeLabel, setSelectedTapeLabel] = useState<string | null>(null);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [draggingLabel, setDraggingLabel] = useState<string | null>(null);
  const [describeRemaining, setDescribeRemaining] = useState<number>(settings.describeLimitSeconds);
  const autoAdvancedRef = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } })
  );

  // Stop voice clip automatically if round changes
  useEffect(() => {
    if (audioPreview.activeKey?.startsWith("tuner-voice-")) {
      audioPreview.stop();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentRound, status]);

  // Optional guessing countdown
  useEffect(() => {
    if (status !== "playing" || roundPhase !== "guessing" || settings.describeLimitSeconds <= 0) {
      autoAdvancedRef.current = false;
      setDescribeRemaining(settings.describeLimitSeconds);
      return;
    }

    const startedAt = roomState.describeStartedAt ?? Date.now();
    const tick = () => {
      const elapsed = (Date.now() - startedAt) / 1000;
      const left = Math.max(0, Math.ceil(settings.describeLimitSeconds - elapsed));
      setDescribeRemaining(left);
      if (left <= 0 && !autoAdvancedRef.current) {
        autoAdvancedRef.current = true;
        onConfirmRound(true);
      }
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [
    status,
    roundPhase,
    settings.describeLimitSeconds,
    roomState.describeStartedAt,
    onConfirmRound,
  ]);

  const tapeByLabel = new Map(poolTapes.map((t) => [t.label, t]));
  const assignedLabels = new Set(slots.filter((s): s is string => Boolean(s)));
  const unassignedTapes = poolTapes.filter((t) => !assignedLabels.has(t.label));

  const currentSlotFilled = Boolean(slots[currentRound - 1]);
  const allSlotsFilled = slots.length > 0 && slots.every(Boolean);

  // Strictly only expose the CURRENT round's voice clip during `guessing`!
  // Earlier rounds are sealed until the Reveal screen (reliance on memos).
  const currentVoiceClip =
    status === "playing" && roundPhase === "guessing"
      ? roomState.voiceClips?.[currentRound]
      : undefined;
  const voicePreviewKey = `tuner-voice-${currentRound}`;
  const isVoicePlaying = audioPreview.activeKey === voicePreviewKey && audioPreview.isPlaying;

  const clearSelection = () => {
    setSelectedTapeLabel(null);
    setSelectedSlotIndex(null);
  };

  const handleSelectRackTape = (label: string) => {
    if (selectedTapeLabel === label) {
      clearSelection();
      return;
    }
    if (selectedSlotIndex !== null) {
      onAssignSlot(label, selectedSlotIndex);
      clearSelection();
      return;
    }
    setSelectedTapeLabel(label);
    setSelectedSlotIndex(null);
  };

  const handleSlotClick = (slotIndex: number) => {
    const existingLabel = slots[slotIndex];

    if (selectedTapeLabel !== null) {
      onAssignSlot(selectedTapeLabel, slotIndex);
      clearSelection();
      return;
    }

    if (selectedSlotIndex !== null) {
      if (selectedSlotIndex === slotIndex) {
        clearSelection();
      } else {
        onSwapSlots(selectedSlotIndex, slotIndex);
        clearSelection();
      }
      return;
    }

    if (existingLabel) {
      setSelectedSlotIndex(slotIndex);
    } else if (unassignedTapes.length === 1 && slotIndex <= maxEditable) {
      onAssignSlot(unassignedTapes[0].label, slotIndex);
    } else {
      setSelectedSlotIndex(slotIndex);
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    const label = String(event.active.data.current?.label ?? "");
    setDraggingLabel(label || null);
    clearSelection();
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingLabel(null);
    const { active, over } = event;
    if (!over) return;
    const targetSlot = over.data.current?.slotIndex;
    if (typeof targetSlot !== "number") return;

    const source = active.data.current?.source;
    if (source === "rack") {
      const label = String(active.data.current?.label ?? "");
      if (label) onAssignSlot(label, targetSlot);
    } else if (source === "slot") {
      const fromSlot = active.data.current?.slotIndex;
      if (typeof fromSlot === "number" && fromSlot !== targetSlot) {
        onSwapSlots(fromSlot, targetSlot);
      }
    }
  };

  const draggingTape = draggingLabel ? tapeByLabel.get(draggingLabel) ?? null : null;

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div className="space-y-4 pb-24 sm:pb-6">
        {/* Status Banner + Current Round Voice Clip Player */}
        <div className="console-card rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#2A221B] bg-[#2A8C82] px-2.5 py-0.5 text-xs font-black text-white">
                  <Headphones className="h-3.5 w-3.5" />
                  你的身份：调音师
                </span>
                <span className="rounded-lg border border-[#2A221B]/30 bg-[#EFE6D5] px-2 py-0.5 font-mono text-xs font-bold text-[#221C17]">
                  {status === "final_review"
                    ? `终审微调 (${slots.filter(Boolean).length}/${totalRounds})`
                    : `第 ${currentRound} / ${totalRounds} 轮`}
                </span>
              </div>

              <p className="mt-2 text-sm font-bold text-[#221C17]">
                {status === "final_review"
                  ? "全部轮次已排满！前几轮传音均已封存，请靠你的便签做最后互换微调，确认后点击开奖。"
                  : roundPhase === "ready_to_listen"
                    ? `等待传声员开始听第 ${currentRound} 段原声——你可以先自由试听磁带池、写好便签！`
                    : roundPhase === "listening"
                      ? `传声员正在盲听第 ${currentRound} 段原声……你可以趁机试听池子里的匿名磁带！`
                      : roundPhase === "ready_to_record"
                        ? `传声员已听完第 ${currentRound} 段原声，准备录制传音……`
                        : roundPhase === "recording_voice"
                          ? `🎙 传声员正在录制第 ${currentRound} 轮传音磁带，马上发过来！`
                          : currentVoiceClip
                            ? `第 ${currentRound} 轮传音已送达！点下方按钮收听（本轮内可反复重听，进入下一轮即封存）。`
                            : `传声员正在通过外部语音复述第 ${currentRound} 段，请匹配后放入 #${String(currentRound).padStart(2, "0")} 槽位！`}
              </p>
            </div>

            {status === "playing" && roundPhase === "guessing" && settings.describeLimitSeconds > 0 && (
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

          {/* Live Recording Pulse Indicator when Transmitter is recording */}
          {status === "playing" && roundPhase === "recording_voice" && (
            <div className="flex items-center gap-2.5 rounded-xl border-2 border-[#E85D2A] bg-[#FDF0EA] px-3.5 py-2.5 text-xs font-black text-[#9E3512]">
              <Mic className="h-4 w-4 animate-pulse text-[#E85D2A]" />
              <span>传声员正在深情模仿中……录完后传音磁带将立刻弹出在这里！</span>
            </div>
          )}

          {/* Current Round Incoming Voice Clip Player (playable infinitely during THIS round only) */}
          {currentVoiceClip && (
            <div className="rounded-xl border-2 border-[#2A221B] bg-[#221C17] p-3.5 text-[#FFFDF8] shadow-[3px_3px_0px_#E85D2A]">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => audioPreview.togglePlay(voicePreviewKey, currentVoiceClip.url)}
                  className="console-btn flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#E85D2A] text-white"
                  aria-label={isVoicePlaying ? "暂停传音" : "播放传声员传音"}
                >
                  {isVoicePlaying ? (
                    <Pause className="h-5 w-5" />
                  ) : (
                    <Play className="h-5 w-5 translate-x-0.5" />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-black text-[#F6C85F]">
                      <Volume2 className="h-4 w-4" />
                      第 {currentRound} 轮 · 传声员传音磁带（{currentVoiceClip.durationSeconds.toFixed(1)}s）
                    </span>
                    <span className="rounded bg-white/15 px-2 py-0.5 text-[10px] font-bold text-[#EFE6D5]">
                      本轮可无限重听 · 下轮封存
                    </span>
                  </div>

                  {/* Animated playback bar */}
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
                      <div
                        className="h-full bg-[#E85D2A] transition-all duration-100"
                        style={{
                          width: `${
                            audioPreview.activeKey === voicePreviewKey
                              ? Math.max(isVoicePlaying ? 4 : 0, Math.round(audioPreview.progress * 100))
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                    {isVoicePlaying && (
                      <Radio className="h-4 w-4 animate-pulse text-[#2A8C82]" />
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {audioPreview.error && (
            <p className="rounded-lg border border-[#E85D2A]/40 bg-[#FDF0EA] px-3 py-1.5 text-xs font-bold text-[#9E3512]">
              {audioPreview.error}
            </p>
          )}

          {/* Selection guidance pill */}
          {(selectedTapeLabel || selectedSlotIndex !== null) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#E85D2A] bg-[#FDF0EA] px-3 py-2 text-xs font-bold text-[#9E3512]">
              <span>
                {selectedTapeLabel
                  ? `已选中 TAPE ${selectedTapeLabel} — 点击任意已解锁卡槽放入（若该槽已有磁带则替换）`
                  : `已选中 #${String((selectedSlotIndex ?? 0) + 1).padStart(2, "0")} 槽位 — 点击另一槽位互换，或点击下方磁带放入`}
              </span>
              <button
                type="button"
                onClick={clearSelection}
                className="rounded-md border border-[#E85D2A] bg-white px-2 py-0.5 text-[11px] font-bold text-[#9E3512]"
              >
                取消选中
              </button>
            </div>
          )}
        </div>

        {/* Main Studio Split: Slots Deck + Unassigned Cassette Rack */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left / Top: Numbered Tape Slots (#01..#N) */}
          <div className="console-deck rounded-2xl p-4 lg:col-span-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-black text-[#221C17]">
                <Disc3 className="h-4 w-4 text-[#E85D2A]" />
                顺序排号卡槽（#01 ~ #{String(totalRounds).padStart(2, "0")}）
              </h3>
              <span className="font-mono text-xs font-bold text-[#685B4E]">
                支持拖拽或点击互换
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {slots.map((label, idx) => {
                const roundNum = idx + 1;
                const isLocked = idx > maxEditable;
                const isCurrent = status === "playing" && roundNum === currentRound;
                const tape = label ? tapeByLabel.get(label) ?? null : null;
                const track = tape ? tracksById.get(tape.trackId) : undefined;
                const previewKey = tape ? `tuner-tape-${tape.label}` : "";

                return (
                  <SlotDropBox
                    key={roundNum}
                    slotIndex={idx}
                    roundNumber={roundNum}
                    isCurrent={isCurrent}
                    isLocked={isLocked}
                    tape={tape}
                    memo={tape ? privateMemos[tape.label] ?? "" : ""}
                    onMemoChange={(text) => {
                      if (tape) onMemoChange(tape.label, text);
                    }}
                    isPlaying={Boolean(
                      tape && audioPreview.activeKey === previewKey && audioPreview.isPlaying
                    )}
                    onTogglePlay={() => {
                      if (tape && track) audioPreview.togglePlay(previewKey, track.publicUrl);
                    }}
                    onClear={() => onClearSlot(idx)}
                    isSelectedSource={selectedSlotIndex === idx}
                    hasActiveSelection={selectedTapeLabel !== null || selectedSlotIndex !== null}
                    onSlotClick={() => handleSlotClick(idx)}
                  />
                );
              })}
            </div>
          </div>

          {/* Right / Bottom: Remaining Anonymous Cassette Rack */}
          <div className="console-card rounded-2xl p-4 lg:col-span-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-black text-[#221C17]">
                <Sparkles className="h-4 w-4 text-[#2A8C82]" />
                待选匿名磁带架（剩余 {unassignedTapes.length} 盘）
              </h3>
              {audioPreview.isPlaying && (
                <button
                  type="button"
                  onClick={audioPreview.stop}
                  className="rounded-lg border border-[#2A221B] bg-[#EFE6D5] px-2.5 py-0.5 text-xs font-bold text-[#221C17] hover:bg-[#E5DAC7]"
                >
                  停止试听
                </button>
              )}
            </div>

            {unassignedTapes.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#2A8C82]/50 bg-[#EDF7F6] px-4 py-10 text-center">
                <CheckCircle2 className="h-9 w-9 text-[#2A8C82]" />
                <p className="mt-2 text-sm font-black text-[#221C17]">
                  全部 {totalRounds} 盘磁带都已入槽！
                </p>
                <p className="mt-1 text-xs text-[#685B4E]">
                  你仍可以直接在左侧卡槽试听、改便签或拖放互换位置。
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {unassignedTapes.map((tape) => {
                  const track = tracksById.get(tape.trackId);
                  const previewKey = `tuner-tape-${tape.label}`;
                  const isThisPlaying =
                    audioPreview.activeKey === previewKey && audioPreview.isPlaying;

                  return (
                    <CassetteCard
                      key={tape.label}
                      tape={tape}
                      audioUrl={track?.publicUrl ?? ""}
                      isPlaying={isThisPlaying}
                      progress={audioPreview.activeKey === previewKey ? audioPreview.progress : 0}
                      memo={privateMemos[tape.label] ?? ""}
                      onMemoChange={(text) => onMemoChange(tape.label, text)}
                      onTogglePlay={() => {
                        if (track) audioPreview.togglePlay(previewKey, track.publicUrl);
                      }}
                      isSelected={selectedTapeLabel === tape.label}
                      onSelect={() => handleSelectRackTape(tape.label)}
                      dragId={`rack-tape-${tape.label}`}
                      dragData={{ source: "rack", label: tape.label }}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Confirm / Submit Bar */}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-[#2A221B] bg-[#FFFDF8]/95 px-4 py-3 backdrop-blur sm:static sm:rounded-2xl sm:border-2 sm:shadow-[4px_4px_0px_#2A221B]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-bold text-[#685B4E]">
              {status === "final_review"
                ? allSlotsFilled
                  ? "所有卡槽均已填满，随时可以提交揭晓答案并解封全部传音！"
                  : "还有空卡槽未放入磁带，请补齐后再提交开奖。"
                : roundPhase !== "guessing"
                  ? `等待传声员完成第 ${currentRound} 轮听原声与传音...`
                  : currentSlotFilled
                    ? `已为 #${String(currentRound).padStart(2, "0")} 放入 TAPE ${slots[currentRound - 1]}（确认后本轮传音将封存）`
                    : `请先为 #${String(currentRound).padStart(2, "0")} 槽位放入一盘磁带`}
            </div>

            {status === "final_review" ? (
              <button
                type="button"
                disabled={!allSlotsFilled}
                onClick={() => {
                  audioPreview.stop();
                  onSubmitFinal();
                }}
                className="console-btn inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E85D2A] px-6 py-3 text-sm font-black text-white sm:w-auto"
              >
                <Sparkles className="h-4 w-4" />
                锁定最终排号 · 开始翻牌开奖！
              </button>
            ) : (
              <button
                type="button"
                disabled={roundPhase !== "guessing" || !currentSlotFilled}
                onClick={() => {
                  audioPreview.stop();
                  onConfirmRound(false);
                }}
                className="console-btn inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E85D2A] px-6 py-3 text-sm font-black text-white sm:w-auto"
              >
                {currentRound >= totalRounds
                  ? `确认 #${String(currentRound).padStart(2, "0")}，进入终审微调`
                  : `确认 #${String(currentRound).padStart(2, "0")}，进入第 ${currentRound + 1} 轮`}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      <DragOverlay>
        {draggingTape ? (
          <div
            className="rounded-xl border-2 border-[#2A221B] px-4 py-2 font-mono text-sm font-black text-white shadow-xl"
            style={{ backgroundColor: draggingTape.color }}
          >
            TAPE {draggingTape.label}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
