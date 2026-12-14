"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  Copy,
  Disc3,
  Home,
  Loader2,
  ShieldAlert,
  Users,
} from "lucide-react";
import { fetchLibrary } from "@/lib/supabase";
import { normalizeRoomCode } from "@/lib/game-engine";
import { useAudioPreview } from "@/hooks/useAudioPreview";
import { useRoomSession } from "@/hooks/useRoomSession";
import { VoiceConsole } from "@/components/VoiceConsole";
import { LobbyView } from "@/components/LobbyView";
import { TransmitterView } from "@/components/TransmitterView";
import { TunerView } from "@/components/TunerView";
import { RevealView } from "@/components/RevealView";
import type { Pack, TrackWithUrl } from "@/lib/types";

function getOrCreateTabPlayerId(): string {
  if (typeof window === "undefined") return "";
  const key = "tc_tab_player_id";
  let id = sessionStorage.getItem(key);
  if (!id) {
    id =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `p_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(key, id);
  }
  return id;
}

function RoomPageContent() {
  const searchParams = useSearchParams();
  const roomCode = normalizeRoomCode(searchParams.get("code") ?? "");

  const [playerId, setPlayerId] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [pendingName, setPendingName] = useState("");
  const [needsNameGate, setNeedsNameGate] = useState(false);

  const [packs, setPacks] = useState<Pack[]>([]);
  const [tracks, setTracks] = useState<TrackWithUrl[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const audioPreview = useAudioPreview();

  // Initialize tab player identity & nickname
  useEffect(() => {
    const id = getOrCreateTabPlayerId();
    setPlayerId(id);

    try {
      const saved = localStorage.getItem("tc_nickname")?.trim();
      if (saved) {
        setPlayerName(saved);
        setNeedsNameGate(false);
      } else {
        setPendingName("");
        setNeedsNameGate(true);
      }
    } catch {
      setNeedsNameGate(true);
    }
  }, []);

  // Load packs & tracks from Supabase
  useEffect(() => {
    setLibraryLoading(true);
    fetchLibrary()
      .then((res) => {
        setPacks(res.packs);
        setTracks(res.tracks);
        setLibraryError(null);
      })
      .catch((err) => {
        setLibraryError(err instanceof Error ? err.message : "加载曲库失败");
      })
      .finally(() => {
        setLibraryLoading(false);
      });
  }, []);

  const defaultPackId = useMemo<number | "all">(() => {
    const def = packs.find((p) => p.is_default) ?? packs[0];
    return def ? def.id : "all";
  }, [packs]);

  const tracksById = useMemo(() => {
    const map = new Map<number, TrackWithUrl>();
    for (const t of tracks) map.set(t.id, t);
    return map;
  }, [tracks]);

  const session = useRoomSession({
    roomCode: needsNameGate || libraryLoading ? "" : roomCode,
    playerId,
    playerName,
    defaultPackId,
    allTracks: tracks,
    isPreviewingAudio: audioPreview.isPlaying,
  });

  // Stop any lingering preview audio when returning to lobby
  useEffect(() => {
    if (session.roomState?.status === "lobby") {
      audioPreview.stop();
    }
  }, [session.roomState?.status, audioPreview.stop]);

  const handleConfirmName = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pendingName.trim().slice(0, 16) || `搭档${Math.floor(10 + Math.random() * 89)}`;
    try {
      localStorage.setItem("tc_nickname", clean);
    } catch {
      // ignore
    }
    setPlayerName(clean);
    setNeedsNameGate(false);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      // ignore
    }
  };

  if (!roomCode) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
        <div className="console-card rounded-2xl p-6">
          <p className="text-lg font-black text-[#221C17]">无效的房间号</p>
          <p className="mt-1 text-xs text-[#685B4E]">
            请从首页创建新房间或输入搭档分享的 6 位房间号进入。
          </p>
          <Link
            href="/"
            className="console-btn mt-4 inline-flex items-center gap-2 rounded-xl bg-[#E85D2A] px-5 py-2.5 text-sm font-black text-white"
          >
            <Home className="h-4 w-4" />
            返回首页
          </Link>
        </div>
      </div>
    );
  }

  if (needsNameGate) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4">
        <form onSubmit={handleConfirmName} className="console-card w-full rounded-3xl p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#2A221B] bg-[#E85D2A] text-white">
              <Disc3 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#685B4E]">受邀加入《磁带暗号》</p>
              <p className="font-mono text-xl font-black tracking-widest text-[#221C17]">
                房间 {roomCode}
              </p>
            </div>
          </div>

          <label className="mt-5 block text-xs font-bold text-[#685B4E]">
            先取个昵称再入座：
          </label>
          <input
            type="text"
            autoFocus
            value={pendingName}
            onChange={(e) => setPendingName(e.target.value)}
            maxLength={16}
            placeholder="例如：调频阿猫"
            className="mt-1.5 w-full rounded-xl border-2 border-[#2A221B] bg-[#FAF5EB] px-3.5 py-2.5 text-sm font-bold text-[#221C17] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            className="console-btn mt-4 w-full rounded-xl bg-[#2A8C82] py-3 text-sm font-black text-white"
          >
            进入录音室房间
          </button>
        </form>
      </div>
    );
  }

  if (libraryLoading) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4">
        <div className="console-card flex flex-col items-center rounded-2xl px-8 py-7 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#E85D2A]" />
          <p className="mt-3 text-sm font-black text-[#221C17]">正在搬运磁带曲库...</p>
        </div>
      </div>
    );
  }

  if (libraryError) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
        <div className="console-card rounded-2xl p-6">
          <ShieldAlert className="mx-auto h-9 w-9 text-[#E85D2A]" />
          <p className="mt-2 text-base font-black text-[#221C17]">曲库加载失败</p>
          <p className="mt-1 text-xs text-[#685B4E]">{libraryError}</p>
          <Link
            href="/"
            className="console-btn mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#221C17] px-4 py-2 text-xs font-bold text-white"
          >
            <Home className="h-4 w-4" />
            返回首页
          </Link>
        </div>
      </div>
    );
  }

  if (session.roomFull) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
        <div className="console-card rounded-2xl p-6">
          <Users className="mx-auto h-9 w-9 text-[#E85D2A]" />
          <h1 className="mt-2 text-lg font-black text-[#221C17]">房间 {roomCode} 已满</h1>
          <p className="mt-1 text-xs text-[#685B4E]">
            《磁带暗号》为双人合作房，当前两位玩家均已入座。你可以回到首页开一个新房间！
          </p>
          <Link
            href="/"
            className="console-btn mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#E85D2A] px-5 py-2.5 text-sm font-black text-white"
          >
            <Home className="h-4 w-4" />
            返回首页另开一房
          </Link>
        </div>
      </div>
    );
  }

  const { roomState, me, peer } = session;
  const currentTrackId =
    roomState && roomState.roundTrackIds.length > 0
      ? roomState.roundTrackIds[roomState.currentRound - 1]
      : undefined;
  const currentTrack = currentTrackId ? tracksById.get(currentTrackId) : undefined;

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-3 py-4 sm:px-6 sm:py-6">
      {/* Studio Top Bar */}
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            className="console-btn flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFFDF8] text-[#221C17]"
            title="返回首页"
            aria-label="返回首页"
          >
            <Home className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-black text-[#221C17]">磁带暗号</span>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1 rounded-lg border-2 border-[#2A221B] bg-[#F3E2BA] px-2 py-0.5 font-mono text-xs font-black tracking-wider text-[#221C17]"
                title="点击复制房间号"
              >
                {roomCode}
                {copiedCode ? (
                  <Check className="h-3 w-3 text-[#2A8C82]" />
                ) : (
                  <Copy className="h-3 w-3 opacity-70" />
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-bold">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#2A221B] px-2.5 py-0.5 ${
              session.channelReady
                ? "bg-[#EDF7F6] text-[#1D6B63]"
                : "bg-[#FDF0EA] text-[#9E3512]"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                session.channelReady ? "bg-[#2A8C82]" : "bg-[#E85D2A] animate-pulse"
              }`}
            />
            {session.channelReady
              ? `在线 ${roomState?.players.length ?? 1}/2`
              : "连接房间中..."}
          </span>
          {me && (
            <span className="hidden rounded-full border-2 border-[#2A221B] bg-[#FFFDF8] px-2.5 py-0.5 text-[#221C17] sm:inline-flex">
              {me.name} · {me.role === "transmitter" ? "传声员" : "调音师"}
            </span>
          )}
        </div>
      </header>

      {/* Persistent Voice Bar */}
      {roomState && me && (
        <div className="mb-4">
          <VoiceConsole
            voiceMode={roomState.settings.voiceMode}
            voiceStatus={session.voiceStatus}
            voiceDetail={session.voiceDetail}
            remoteStream={session.remoteStream}
            manualMuted={session.manualMuted}
            onToggleManualMute={() => session.setManualMuted((v) => !v)}
            myMicStatus={session.myMicStatus}
            autoMuteReason={session.autoMuteReason}
            peer={peer}
            peerOnline={session.peerOnline}
            onSwitchVoiceMode={(mode) => session.actions.updateSettings({ voiceMode: mode })}
            onRetryVoice={session.retryVoiceConnect}
          />
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {!roomState || !me ? (
          <div className="console-card mx-auto mt-10 flex max-w-md flex-col items-center rounded-2xl p-8 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#E85D2A]" />
            <p className="mt-3 text-sm font-black text-[#221C17]">正在同步房间状态...</p>
            <p className="mt-1 text-xs text-[#685B4E]">房间号 {roomCode}</p>
          </div>
        ) : roomState.status === "lobby" ? (
          <LobbyView
            roomState={roomState}
            me={me}
            peer={peer}
            onlineIds={session.onlineIds}
            packs={packs}
            tracks={tracks}
            onSwapRoles={session.actions.swapRoles}
            onUpdateSettings={session.actions.updateSettings}
            onToggleReady={session.actions.toggleReady}
            onStartMatch={session.actions.startMatch}
          />
        ) : roomState.status === "revealing" ? (
          <RevealView
            roomState={roomState}
            tracksById={tracksById}
            audioPreview={audioPreview}
            onAdvanceReveal={session.actions.advanceReveal}
            onRematch={session.actions.rematch}
          />
        ) : me.role === "transmitter" ? (
          <TransmitterView
            roomState={roomState}
            currentTrack={currentTrack}
            onBeginListening={session.actions.beginListening}
            onFinishListening={session.actions.finishListening}
          />
        ) : (
          <TunerView
            roomState={roomState}
            tracksById={tracksById}
            privateMemos={session.privateMemos}
            onMemoChange={session.setMemoForTape}
            audioPreview={audioPreview}
            onAssignSlot={session.actions.assignSlot}
            onSwapSlots={session.actions.swapSlots}
            onClearSlot={session.actions.clearSlot}
            onConfirmRound={session.actions.confirmRound}
            onSubmitFinal={session.actions.submitFinal}
          />
        )}
      </main>
    </div>
  );
}

export default function RoomPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4">
          <div className="console-card flex flex-col items-center rounded-2xl px-8 py-7 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-[#E85D2A]" />
            <p className="mt-3 text-sm font-black text-[#221C17]">正在打开录音室房间...</p>
          </div>
        </div>
      }
    >
      <RoomPageContent />
    </Suspense>
  );
}
