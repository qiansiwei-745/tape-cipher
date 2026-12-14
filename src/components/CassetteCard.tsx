"use client";

import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Pause, Play, StickyNote } from "lucide-react";
import type { PoolTape } from "@/lib/types";

interface CassetteCardProps {
  tape: PoolTape;
  audioUrl: string;
  isPlaying: boolean;
  progress: number; // 0..1
  memo: string;
  onMemoChange: (value: string) => void;
  onTogglePlay: () => void;
  isSelected: boolean;
  onSelect: () => void;
  /** Optional slot badge if rendered inside or referencing a slot */
  assignedSlotNumber?: number | null;
  compact?: boolean;
  dragId: string;
  dragData: Record<string, unknown>;
}

export function CassetteCard({
  tape,
  isPlaying,
  progress,
  memo,
  onMemoChange,
  onTogglePlay,
  isSelected,
  onSelect,
  assignedSlotNumber,
  compact = false,
  dragId,
  dragData,
}: CassetteCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: dragId,
    data: dragData,
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    zIndex: isDragging ? 50 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      className={`group relative rounded-xl border-2 border-[#2A221B] bg-[#FFFDF8] transition-all select-none ${
        isDragging ? "opacity-85 shadow-xl rotate-1" : "shadow-[3px_3px_0px_#2A221B]"
      } ${
        isSelected
          ? "ring-3 ring-[#E85D2A] ring-offset-2 ring-offset-[#F6F0E4]"
          : "hover:-translate-y-0.5"
      }`}
    >
      {/* Colored Retro Cassette Top Spine */}
      <div
        className="flex items-center justify-between rounded-t-[10px] border-b-2 border-[#2A221B] px-2.5 py-1.5 text-white"
        style={{ backgroundColor: tape.color }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            {...listeners}
            {...attributes}
            onClick={(e) => e.stopPropagation()}
            className="cursor-grab touch-none rounded p-0.5 text-white/90 hover:bg-black/15 active:cursor-grabbing"
            title="按住拖拽排号"
            aria-label={`拖拽磁带 ${tape.label}`}
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <span className="font-mono text-sm font-black tracking-wider">
            TAPE {tape.label}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {assignedSlotNumber ? (
            <span className="rounded bg-[#221C17] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F6F0E4]">
              #{String(assignedSlotNumber).padStart(2, "0")}
            </span>
          ) : (
            <span className="rounded bg-black/20 px-1.5 py-0.5 font-mono text-[10px] font-bold">
              待排号
            </span>
          )}
        </div>
      </div>

      {/* Cassette Body: Reels + Play Button */}
      <div className={compact ? "p-2" : "p-2.5"}>
        <div className="flex items-center gap-2.5">
          {/* Play / Pause Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePlay();
            }}
            className="console-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white"
            style={{ backgroundColor: isPlaying ? "#221C17" : tape.color }}
            aria-label={isPlaying ? `暂停试听磁带 ${tape.label}` : `试听磁带 ${tape.label}`}
          >
            {isPlaying ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 translate-x-0.5" />
            )}
          </button>

          {/* Cassette Spool Window */}
          <div className="flex flex-1 flex-col gap-1">
            <div className="flex items-center justify-between rounded-lg border border-[#2A221B]/30 bg-[#EFE6D5] px-2.5 py-1.5">
              {/* Left reel */}
              <div
                className={`flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#2A221B] bg-[#FFFDF8] ${
                  isPlaying ? "animate-reel" : ""
                }`}
              >
                <div className="h-1.5 w-1.5 rounded-full bg-[#2A221B]" />
              </div>

              {/* Tape Bridge / Live EQ */}
              {isPlaying ? (
                <div className="flex h-4 items-end gap-0.5">
                  <span className="eq-bar h-full w-1 rounded-full" style={{ backgroundColor: tape.color }} />
                  <span className="eq-bar eq-bar-2 h-full w-1 rounded-full" style={{ backgroundColor: tape.color }} />
                  <span className="eq-bar eq-bar-3 h-full w-1 rounded-full" style={{ backgroundColor: tape.color }} />
                  <span className="eq-bar eq-bar-4 h-full w-1 rounded-full" style={{ backgroundColor: tape.color }} />
                </div>
              ) : (
                <div className="h-1.5 flex-1 mx-2 rounded-full bg-[#2A221B]/15" />
              )}

              {/* Right reel */}
              <div
                className={`flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#2A221B] bg-[#FFFDF8] ${
                  isPlaying ? "animate-reel" : ""
                }`}
              >
                <div className="h-1.5 w-1.5 rounded-full bg-[#2A221B]" />
              </div>
            </div>

            {/* Tiny progress bar */}
            <div className="h-1 w-full overflow-hidden rounded-full bg-[#E5DAC7]">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${isPlaying ? Math.max(4, Math.round(progress * 100)) : 0}%`,
                  backgroundColor: tape.color,
                }}
              />
            </div>
          </div>
        </div>

        {/* Private Memo Input (handwritten cassette label strip) */}
        <div
          className="mt-2 flex items-center gap-1.5 rounded-lg border border-dashed border-[#2A221B]/35 bg-[#FAF5EB] px-2 py-1"
          onClick={(e) => e.stopPropagation()}
        >
          <StickyNote className="h-3.5 w-3.5 shrink-0 text-[#8A7B6A]" />
          <input
            type="text"
            value={memo}
            onChange={(e) => onMemoChange(e.target.value)}
            maxLength={32}
            placeholder="记个便签（仅自己可见）..."
            className="w-full bg-transparent text-xs font-medium text-[#221C17] placeholder:text-[#A49582] focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
