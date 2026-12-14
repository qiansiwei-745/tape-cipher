"use client";

import {
  ArrowLeftRight,
  Check,
  Clock,
  Copy,
  Disc3,
  Headphones,
  Mic,
  Play,
  Sliders,
  Sparkles,
  Users,
} from "lucide-react";
import { useState } from "react";
import type {
  GameSettings,
  ListenDurationOption,
  Pack,
  PlayerInfo,
  RecordDurationOption,
  RoomState,
  RoundTimeLimitOption,
  TrackWithUrl,
} from "@/lib/types";

interface LobbyViewProps {
  roomState: RoomState;
  me: PlayerInfo;
  peer: PlayerInfo | null;
  onlineIds: Set<string>;
  packs: Pack[];
  tracks: TrackWithUrl[];
  onSwapRoles: () => void;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onToggleReady: () => void;
  onStartMatch: () => void;
}

const LISTEN_OPTIONS: { value: ListenDurationOption; label: string }[] = [
  { value: 10, label: "10 秒" },
  { value: 15, label: "15 秒（推荐）" },
  { value: 30, label: "30 秒" },
  { value: 0, label: "播完一遍" },
];

const RECORD_OPTIONS: { value: RecordDurationOption; label: string }[] = [
  { value: 5, label: "5 秒（极速）" },
  { value: 10, label: "10 秒" },
  { value: 15, label: "15 秒（推荐）" },
  { value: 30, label: "30 秒" },
];

const DESCRIBE_LIMIT_OPTIONS: { value: RoundTimeLimitOption; label: string }[] = [
  { value: 0, label: "不限时（默认）" },
  { value: 30, label: "30 秒" },
  { value: 45, label: "45 秒" },
  { value: 60, label: "60 秒" },
  { value: 90, label: "90 秒" },
];

export function LobbyView({
  roomState,
  me,
  peer,
  onlineIds,
  packs,
  tracks,
  onSwapRoles,
  onUpdateSettings,
  onToggleReady,
  onStartMatch,
}: LobbyViewProps) {
  const [copiedType, setCopiedType] = useState<"code" | "link" | null>(null);

  const transmitter = roomState.players.find((p) => p.role === "transmitter") ?? null;
  const tuner = roomState.players.find((p) => p.role === "tuner") ?? null;

  const selectedPoolTracks =
    roomState.settings.packId === "all"
      ? tracks
      : tracks.filter((t) => t.pack_id === roomState.settings.packId);

  const maxRounds = Math.max(2, selectedPoolTracks.length);
  const effectiveRounds = Math.min(roomState.settings.roundCount, maxRounds);

  const bothJoined = roomState.players.length === 2;
  const bothReady = bothJoined && roomState.players.every((p) => p.ready);
  const canStart = bothReady && selectedPoolTracks.length >= 2;

  const copyText = async (text: string, type: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // ignore
    }
  };

  const inviteUrl =
    typeof window !== "undefined"
      ? new URL(`?code=${roomState.code}`, window.location.href).toString()
      : "";

  const roundPresets = [5, 8, 10, 12, 15].filter((n) => n <= maxRounds);
  if (!roundPresets.includes(maxRounds) && maxRounds >= 2) {
    roundPresets.push(maxRounds);
  }
  roundPresets.sort((a, b) => a - b);

  return (
    <div className="space-y-5">
      {/* Room Code & Invite Strip */}
      <div className="console-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-bold tracking-widest text-[#685B4E] uppercase">
              STUDIO ROOM CODE
            </p>
            <div className="mt-1 flex items-center gap-3">
              <span className="font-mono text-3xl font-black tracking-[0.2em] text-[#221C17] sm:text-4xl">
                {roomState.code}
              </span>
              <span className="rounded-full border-2 border-[#2A221B] bg-[#F3E2BA] px-2.5 py-0.5 text-xs font-bold text-[#221C17]">
                {roomState.players.length} / 2 人已入座
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[#685B4E]">
              把房间号或邀请链接发给搭档；开奖时可以一键对比每轮“传声员录音 vs 真实原声”！
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => copyText(roomState.code, "code")}
              className="console-btn inline-flex items-center gap-1.5 rounded-xl bg-[#FFFDF8] px-3.5 py-2 text-sm font-bold text-[#221C17]"
            >
              {copiedType === "code" ? (
                <Check className="h-4 w-4 text-[#2A8C82]" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copiedType === "code" ? "已复制房间号" : "复制房间号"}
            </button>
            <button
              type="button"
              onClick={() => copyText(inviteUrl, "link")}
              className="console-btn inline-flex items-center gap-1.5 rounded-xl bg-[#E85D2A] px-3.5 py-2 text-sm font-bold text-white"
            >
              {copiedType === "link" ? (
                <Check className="h-4 w-4" />
              ) : (
                <Users className="h-4 w-4" />
              )}
              {copiedType === "link" ? "已复制链接" : "复制邀请链接"}
            </button>
          </div>
        </div>
      </div>

      {/* Two-Seat Role Assignment */}
      <div className="console-deck rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-black text-[#221C17]">
            <Disc3 className="h-5 w-5 text-[#E85D2A]" />
            双人角色席位
          </h2>
          <button
            type="button"
            onClick={onSwapRoles}
            className="console-btn inline-flex items-center gap-1.5 rounded-xl bg-[#FFFDF8] px-3 py-1.5 text-xs font-bold text-[#221C17]"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-[#E85D2A]" />
            互换角色
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Seat 1: Transmitter */}
          <div className="console-card-sm rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#2A221B] bg-[#E85D2A] px-2.5 py-1 text-xs font-black text-white">
                <Mic className="h-3.5 w-3.5" />
                玩家一 · 传声员
              </span>
              {transmitter && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    transmitter.ready
                      ? "bg-[#2A8C82] text-white"
                      : "bg-[#EFE6D5] text-[#685B4E]"
                  }`}
                >
                  {transmitter.ready ? "已准备" : "未准备"}
                </span>
              )}
            </div>
            <p className="mt-2.5 text-xs text-[#685B4E]">
              每轮先限时盲听原声，封存后限时录制 1 条传音发给搭档（可腾出双手拍手打节拍），结尾自动对比原声！
            </p>
            <div className="mt-3 flex items-center justify-between rounded-lg border border-[#2A221B]/20 bg-[#FAF5EB] px-3 py-2">
              {transmitter ? (
                <>
                  <span className="font-bold text-[#221C17]">
                    {transmitter.name}
                    {transmitter.id === me.id && (
                      <span className="ml-1.5 text-xs text-[#E85D2A]">（你）</span>
                    )}
                  </span>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      onlineIds.has(transmitter.id) ? "bg-[#2A8C82]" : "bg-[#D99B26]"
                    }`}
                  />
                </>
              ) : (
                <span className="text-sm font-medium text-[#9A8B7A]">等待搭档入座...</span>
              )}
            </div>
          </div>

          {/* Seat 2: Tuner */}
          <div className="console-card-sm rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#2A221B] bg-[#2A8C82] px-2.5 py-1 text-xs font-black text-white">
                <Headphones className="h-3.5 w-3.5" />
                玩家二 · 调音师
              </span>
              {tuner && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    tuner.ready
                      ? "bg-[#2A8C82] text-white"
                      : "bg-[#EFE6D5] text-[#685B4E]"
                  }`}
                >
                  {tuner.ready ? "已准备" : "未准备"}
                </span>
              )}
            </div>
            <p className="mt-2.5 text-xs text-[#685B4E]">
              本轮内可反复重听传声员传音（进下一轮即封存），自由试听匿名磁带池并记便签，排号与随时换位！
            </p>
            <div className="mt-3 flex items-center justify-between rounded-lg border border-[#2A221B]/20 bg-[#FAF5EB] px-3 py-2">
              {tuner ? (
                <>
                  <span className="font-bold text-[#221C17]">
                    {tuner.name}
                    {tuner.id === me.id && (
                      <span className="ml-1.5 text-xs text-[#2A8C82]">（你）</span>
                    )}
                  </span>
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      onlineIds.has(tuner.id) ? "bg-[#2A8C82]" : "bg-[#D99B26]"
                    }`}
                  />
                </>
              ) : (
                <span className="text-sm font-medium text-[#9A8B7A]">等待搭档入座...</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Match Settings Console */}
      <div className="console-card rounded-2xl p-4 sm:p-5 space-y-4">
        <h2 className="flex items-center gap-2 text-base font-black text-[#221C17]">
          <Sliders className="h-5 w-5 text-[#2A8C82]" />
          对局参数调音台
        </h2>

        {/* Pack Selector */}
        <div>
          <label className="mb-2 block text-xs font-bold text-[#685B4E]">
            选择曲包（当前可用 {selectedPoolTracks.length} 盘磁带）
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {packs.map((pack) => {
              const count = tracks.filter((t) => t.pack_id === pack.id).length;
              const active = roomState.settings.packId === pack.id;
              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      packId: pack.id,
                      roundCount: Math.min(roomState.settings.roundCount, Math.max(2, count)),
                    })
                  }
                  className={`rounded-xl border-2 border-[#2A221B] p-3 text-left transition ${
                    active
                      ? "bg-[#221C17] text-[#FFFDF8] shadow-[3px_3px_0px_#E85D2A]"
                      : "bg-[#FAF5EB] text-[#221C17] hover:bg-[#EFE6D5]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-sm font-black">
                      <span
                        className="h-3 w-3 rounded-full border border-white/50"
                        style={{ backgroundColor: pack.accent_color }}
                      />
                      {pack.name}
                    </span>
                    <span className="rounded-md bg-black/15 px-1.5 py-0.5 font-mono text-xs font-bold">
                      {count} 首
                    </span>
                  </div>
                  {pack.description && (
                    <p
                      className={`mt-1 line-clamp-2 text-[11px] ${
                        active ? "text-[#DFD5C5]" : "text-[#685B4E]"
                      }`}
                    >
                      {pack.description}
                    </p>
                  )}
                </button>
              );
            })}

            {packs.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    packId: "all",
                    roundCount: Math.min(10, Math.max(2, tracks.length)),
                  })
                }
                className={`rounded-xl border-2 border-[#2A221B] p-3 text-left transition ${
                  roomState.settings.packId === "all"
                    ? "bg-[#221C17] text-[#FFFDF8] shadow-[3px_3px_0px_#2A8C82]"
                    : "bg-[#FAF5EB] text-[#221C17] hover:bg-[#EFE6D5]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-sm font-black">
                    <Sparkles className="h-3.5 w-3.5 text-[#D99B26]" />
                    全曲库随机混抽
                  </span>
                  <span className="rounded-md bg-black/15 px-1.5 py-0.5 font-mono text-xs font-bold">
                    {tracks.length} 首
                  </span>
                </div>
                <p
                  className={`mt-1 text-[11px] ${
                    roomState.settings.packId === "all" ? "text-[#DFD5C5]" : "text-[#685B4E]"
                  }`}
                >
                  跨曲包随机抽取本局磁带，惊喜感更强。
                </p>
              </button>
            )}
          </div>
        </div>

        {/* Rounds + Listen Duration + Record Duration + Guessing Limit */}
        <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2 lg:grid-cols-4">
          {/* Rounds */}
          <div>
            <label className="mb-1.5 flex items-center justify-between text-xs font-bold text-[#685B4E]">
              <span>本局轮数</span>
              <span className="font-mono text-sm font-black text-[#E85D2A]">
                {effectiveRounds} 轮
              </span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {roundPresets.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => onUpdateSettings({ roundCount: n })}
                  className={`rounded-lg border-2 border-[#2A221B] px-2.5 py-1 font-mono text-xs font-bold transition ${
                    effectiveRounds === n
                      ? "bg-[#E85D2A] text-white"
                      : "bg-[#FAF5EB] text-[#221C17] hover:bg-[#EFE6D5]"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            {maxRounds > 2 && (
              <input
                type="range"
                min={2}
                max={maxRounds}
                value={effectiveRounds}
                onChange={(e) => onUpdateSettings({ roundCount: Number(e.target.value) })}
                className="mt-2 w-full accent-[#E85D2A]"
              />
            )}
          </div>

          {/* Listen Duration */}
          <div>
            <label className="mb-1.5 flex items-center gap-1 text-xs font-bold text-[#685B4E]">
              <Clock className="h-3.5 w-3.5" />
              听原声时长
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {LISTEN_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdateSettings({ listenSeconds: opt.value })}
                  className={`rounded-lg border-2 border-[#2A221B] px-2 py-1.5 text-xs font-bold transition ${
                    roomState.settings.listenSeconds === opt.value
                      ? "bg-[#2A8C82] text-white"
                      : "bg-[#FAF5EB] text-[#221C17] hover:bg-[#EFE6D5]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Record Max Duration */}
          <div>
            <label className="mb-1.5 flex items-center gap-1 text-xs font-bold text-[#685B4E]">
              <Mic className="h-3.5 w-3.5" />
              传音录制上限
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {RECORD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={roomState.settings.voiceMode !== "recorded"}
                  onClick={() => onUpdateSettings({ recordMaxSeconds: opt.value })}
                  className={`rounded-lg border-2 border-[#2A221B] px-2 py-1.5 text-xs font-bold transition disabled:opacity-40 ${
                    roomState.settings.recordMaxSeconds === opt.value
                      ? "bg-[#E85D2A] text-white"
                      : "bg-[#FAF5EB] text-[#221C17] hover:bg-[#EFE6D5]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Guessing Limit */}
          <div>
            <label className="mb-1.5 flex items-center gap-1 text-xs font-bold text-[#685B4E]">
              <Clock className="h-3.5 w-3.5" />
              调音师排号限时
            </label>
            <div className="flex flex-wrap gap-1.5">
              {DESCRIBE_LIMIT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdateSettings({ describeLimitSeconds: opt.value })}
                  className={`rounded-lg border-2 border-[#2A221B] px-2.5 py-1.5 text-xs font-bold transition ${
                    roomState.settings.describeLimitSeconds === opt.value
                      ? "bg-[#221C17] text-white"
                      : "bg-[#FAF5EB] text-[#221C17] hover:bg-[#EFE6D5]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Action Bar: Ready + Start */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs font-medium text-[#685B4E]">
          {!bothJoined
            ? "等待第二位玩家通过房间号或链接加入..."
            : selectedPoolTracks.length < 2
              ? "当前曲包音频不足 2 首，请先更换曲包或在后台上传音频。"
              : !bothReady
                ? "双方点击“准备就绪”后即可发车！"
                : "两位玩家均已就绪，随时可以开始录制对局！"}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onToggleReady}
            className={`console-btn flex-1 rounded-xl px-5 py-3 text-sm font-black sm:flex-none ${
              me.ready
                ? "bg-[#EFE6D5] text-[#221C17]"
                : "bg-[#2A8C82] text-white"
            }`}
          >
            {me.ready ? "取消准备" : "我已准备就绪"}
          </button>

          <button
            type="button"
            onClick={onStartMatch}
            disabled={!canStart}
            className="console-btn inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#E85D2A] px-6 py-3 text-sm font-black text-white sm:flex-none"
          >
            <Play className="h-4 w-4 fill-current" />
            开始 {effectiveRounds} 轮对局
          </button>
        </div>
      </div>

      {!peer && (
        <p className="text-center text-xs text-[#8A7B6A]">
          小提示：你想先自己双开测试的话，复制邀请链接到另一个浏览器标签页打开即可模拟第二位玩家！
        </p>
      )}
    </div>
  );
}
