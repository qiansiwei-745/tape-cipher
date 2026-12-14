"use client";

import { Headphones, Mic, PhoneCall, Radio } from "lucide-react";
import type { PlayerInfo, RoomState, VoiceMode } from "@/lib/types";

interface VoiceConsoleProps {
  roomState: RoomState;
  peer: PlayerInfo | null;
  peerOnline: boolean;
  onSwitchVoiceMode: (mode: VoiceMode) => void;
}

function getLivePhaseTag(roomState: RoomState): { text: string; tone: string } | null {
  if (roomState.status === "lobby") return null;
  if (roomState.status === "revealing") {
    return { text: "全部传音已解封 · 可对比回听", tone: "bg-[#D99B26] text-[#221C17]" };
  }
  if (roomState.status === "final_review") {
    return { text: "终审微调中", tone: "bg-[#2A8C82] text-white" };
  }
  switch (roomState.roundPhase) {
    case "ready_to_listen":
      return { text: `第 ${roomState.currentRound} 轮 · 等待传声员播原声`, tone: "bg-[#EFE6D5] text-[#5C5045]" };
    case "listening":
      return { text: `第 ${roomState.currentRound} 轮 · 传声员正在盲听原声`, tone: "bg-[#E85D2A] text-white" };
    case "ready_to_record":
      return { text: `第 ${roomState.currentRound} 轮 · 等待传声员录制传音`, tone: "bg-[#F3E2BA] text-[#221C17]" };
    case "recording_voice":
      return { text: `第 ${roomState.currentRound} 轮 · 传声员正在录传音...`, tone: "bg-[#C83E1D] text-white animate-pulse" };
    case "guessing":
      return {
        text:
          roomState.settings.voiceMode === "recorded"
            ? `第 ${roomState.currentRound} 轮 · 传音已送达，调音师排号中`
            : `第 ${roomState.currentRound} 轮 · 外部复述与排号中`,
        tone: "bg-[#2A8C82] text-white",
      };
  }
}

export function VoiceConsole({
  roomState,
  peer,
  peerOnline,
  onSwitchVoiceMode,
}: VoiceConsoleProps) {
  const { voiceMode, recordMaxSeconds } = roomState.settings;
  const phaseTag = getLivePhaseTag(roomState);

  return (
    <div className="console-card-sm rounded-xl px-3 py-2.5 sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {voiceMode === "recorded" ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#2A221B] bg-[#2A8C82] px-2.5 py-1 text-xs font-black text-white">
              <Mic className="h-3.5 w-3.5" />
              内置录制传音（单轮 1 次 · 最长 {recordMaxSeconds}s · MP3 跨端互通）
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#2A221B] bg-[#EFE6D5] px-2.5 py-1 text-xs font-bold text-[#221C17]">
              <PhoneCall className="h-3.5 w-3.5 text-[#685B4E]" />
              外部语音模式（微信 / Discord / 面对面口头复述）
            </span>
          )}

          {phaseTag && (
            <span
              className={`inline-flex items-center gap-1 rounded-full border border-[#2A221B] px-2.5 py-0.5 text-[11px] font-bold ${phaseTag.tone}`}
            >
              <Radio className="h-3 w-3" />
              {phaseTag.text}
            </span>
          )}

          {peer && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#685B4E]">
              <span
                className={`h-2 w-2 rounded-full ${
                  peerOnline ? "bg-[#2A8C82]" : "bg-[#D99B26]"
                }`}
              />
              搭档 {peer.name}：{peerOnline ? "在线" : "离线/重连中"}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            onSwitchVoiceMode(voiceMode === "recorded" ? "external" : "recorded")
          }
          className="inline-flex items-center gap-1 rounded-lg border-2 border-[#2A221B] bg-[#FFFDF8] px-2.5 py-1 text-xs font-bold text-[#221C17] transition hover:bg-[#EFE6D5]"
        >
          <Headphones className="h-3.5 w-3.5" />
          {voiceMode === "recorded" ? "改用外部语音" : "切回内置录制传音"}
        </button>
      </div>
    </div>
  );
}
