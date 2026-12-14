"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase";
import {
  advanceRevealStep,
  assignTapeToSlot,
  beginListeningPhase,
  beginRecordingPhase,
  clearSlotPosition,
  confirmRoundAndAdvance,
  createInitialRoomState,
  finishListeningPhase,
  returnToLobby,
  setPlayerReady,
  startGameMatch,
  submitFinalRanking,
  submitVoiceClipAndAdvance,
  swapPlayerRoles,
  swapSlotPositions,
  updateRoomSettings,
  upsertPlayerInRoom,
} from "@/lib/game-engine";
import type { GameSettings, RoomState, TrackWithUrl, VoiceClipInfo } from "@/lib/types";

interface UseRoomSessionParams {
  roomCode: string;
  playerId: string;
  playerName: string;
  defaultPackId: number | "all";
  allTracks: TrackWithUrl[];
}

type IntentPayload =
  | { kind: "join"; id: string; name: string }
  | { kind: "toggle_ready"; id: string; ready: boolean }
  | { kind: "swap_roles" }
  | { kind: "update_settings"; partial: Partial<GameSettings> }
  | { kind: "request_sync"; id: string; name: string };

export function useRoomSession({
  roomCode,
  playerId,
  playerName,
  defaultPackId,
  allTracks,
}: UseRoomSessionParams) {
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [roomFull, setRoomFull] = useState(false);
  const [channelReady, setChannelReady] = useState(false);
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());
  const [privateMemos, setPrivateMemos] = useState<Record<string, string>>({});

  const stateRef = useRef<RoomState | null>(null);
  stateRef.current = roomState;
  const channelRef = useRef<RealtimeChannel | null>(null);

  // Restore saved private memos for this room on mount
  useEffect(() => {
    if (typeof window === "undefined" || !roomCode) return;
    try {
      const raw = sessionStorage.getItem(`tc_memos_${roomCode}`);
      if (raw) setPrivateMemos(JSON.parse(raw));
    } catch {
      // ignore
    }
  }, [roomCode]);

  const setMemoForTape = useCallback(
    (label: string, text: string) => {
      setPrivateMemos((prev) => {
        const next = { ...prev, [label]: text };
        try {
          sessionStorage.setItem(`tc_memos_${roomCode}`, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [roomCode]
  );

  // Persist RoomState snapshot in sessionStorage for seamless F5 refresh recovery
  const commitState = useCallback(
    (next: RoomState, shouldBroadcast = true) => {
      stateRef.current = next;
      setRoomState(next);
      try {
        sessionStorage.setItem(`tc_room_${roomCode}`, JSON.stringify(next));
      } catch {
        // ignore
      }
      if (shouldBroadcast && channelRef.current) {
        channelRef.current.send({
          type: "broadcast",
          event: "room_state",
          payload: { state: next },
        });
      }
    },
    [roomCode]
  );

  const sendIntent = useCallback((intent: IntentPayload) => {
    if (!channelRef.current) return;
    channelRef.current.send({
      type: "broadcast",
      event: "player_intent",
      payload: intent,
    });
  }, []);

  const me = useMemo(
    () => roomState?.players.find((p) => p.id === playerId) ?? null,
    [roomState, playerId]
  );
  const peer = useMemo(
    () => roomState?.players.find((p) => p.id !== playerId) ?? null,
    [roomState, playerId]
  );

  // Setup Supabase Realtime channel (Presence + Broadcast)
  useEffect(() => {
    if (!roomCode || !playerId || !playerName) return;

    const supabase = getSupabaseClient();
    const channelName = `tape-cipher-room-${roomCode}`;
    const channel = supabase.channel(channelName, {
      config: {
        broadcast: { self: false },
        presence: { key: playerId },
      },
    });
    channelRef.current = channel;

    // Load any cached room state from this tab (F5 refresh recovery)
    let cachedState: RoomState | null = null;
    try {
      const raw = sessionStorage.getItem(`tc_room_${roomCode}`);
      if (raw) {
        const parsed = JSON.parse(raw) as RoomState;
        if (parsed && parsed.code === roomCode && parsed.settings?.recordMaxSeconds) {
          cachedState = parsed;
          stateRef.current = parsed;
          setRoomState(parsed);
        }
      }
    } catch {
      // ignore
    }

    let initTimer: ReturnType<typeof setTimeout> | null = null;

    channel.on("broadcast", { event: "room_state" }, ({ payload }) => {
      const incoming = (payload as { state?: RoomState })?.state;
      if (!incoming || incoming.code !== roomCode) return;

      const current = stateRef.current;
      const shouldAccept =
        !current ||
        incoming.version > current.version ||
        (incoming.version === current.version &&
          incoming.players.length > current.players.length);

      if (shouldAccept) {
        if (initTimer) {
          clearTimeout(initTimer);
          initTimer = null;
        }
        const alreadyIn = incoming.players.some((p) => p.id === playerId);
        if (!alreadyIn && incoming.players.length >= 2) {
          setRoomFull(true);
        } else {
          setRoomFull(false);
        }
        if (current && current.status !== "lobby" && incoming.status === "lobby") {
          setPrivateMemos({});
          try {
            sessionStorage.removeItem(`tc_memos_${roomCode}`);
          } catch {
            // ignore
          }
        }
        commitState(incoming, false);
      }
    });

    channel.on("broadcast", { event: "player_intent" }, ({ payload }) => {
      const intent = payload as IntentPayload;
      const current = stateRef.current;
      if (!current) return;

      const iAmHost = current.players.some((p) => p.id === playerId && p.isHost);

      if (intent.kind === "request_sync") {
        if (iAmHost) {
          const { state: next, joined } = upsertPlayerInRoom(current, {
            id: intent.id,
            name: intent.name,
          });
          commitState(joined ? next : current, true);
        } else {
          commitState(current, true);
        }
        return;
      }

      if (!iAmHost) return;

      if (intent.kind === "join") {
        const { state: next, joined } = upsertPlayerInRoom(current, {
          id: intent.id,
          name: intent.name,
        });
        commitState(joined ? next : current, true);
      } else if (intent.kind === "toggle_ready") {
        commitState(setPlayerReady(current, intent.id, intent.ready), true);
      } else if (intent.kind === "swap_roles") {
        commitState(swapPlayerRoles(current), true);
      } else if (intent.kind === "update_settings") {
        commitState(updateRoomSettings(current, intent.partial), true);
      }
    });

    channel.on("presence", { event: "sync" }, () => {
      const presenceState = channel.presenceState();
      const ids = new Set<string>(Object.keys(presenceState));
      setOnlineIds(ids);
    });

    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        setChannelReady(true);
        await channel.track({
          playerId,
          name: playerName,
          joinedAt: Date.now(),
        });

        channel.send({
          type: "broadcast",
          event: "player_intent",
          payload: {
            kind: "request_sync",
            id: playerId,
            name: playerName,
          } satisfies IntentPayload,
        });

        initTimer = setTimeout(() => {
          const cur = stateRef.current;
          if (!cur) {
            const initial = createInitialRoomState(
              roomCode,
              { id: playerId, name: playerName },
              defaultPackId
            );
            commitState(initial, true);
          } else if (cachedState) {
            const { state: merged } = upsertPlayerInRoom(cur, {
              id: playerId,
              name: playerName,
            });
            commitState(merged, true);
          }
        }, 850);
      }
    });

    return () => {
      if (initTimer) clearTimeout(initTimer);
      channel.unsubscribe();
      supabase.removeChannel(channel);
      channelRef.current = null;
      setChannelReady(false);
    };
  }, [roomCode, playerId, playerName, defaultPackId, commitState]);

  const peerOnline = peer ? onlineIds.has(peer.id) : false;

  // Room Actions
  const handleToggleReady = useCallback(() => {
    const cur = stateRef.current;
    if (!cur || !me) return;
    const nextReady = !me.ready;
    if (me.isHost) {
      commitState(setPlayerReady(cur, playerId, nextReady), true);
    } else {
      sendIntent({ kind: "toggle_ready", id: playerId, ready: nextReady });
    }
  }, [me, playerId, commitState, sendIntent]);

  const handleSwapRoles = useCallback(() => {
    const cur = stateRef.current;
    if (!cur || !me) return;
    if (me.isHost) {
      commitState(swapPlayerRoles(cur), true);
    } else {
      sendIntent({ kind: "swap_roles" });
    }
  }, [me, commitState, sendIntent]);

  const handleUpdateSettings = useCallback(
    (partial: Partial<GameSettings>) => {
      const cur = stateRef.current;
      if (!cur || !me) return;
      if (me.isHost) {
        commitState(updateRoomSettings(cur, partial), true);
      } else {
        sendIntent({ kind: "update_settings", partial });
      }
    },
    [me, commitState, sendIntent]
  );

  const handleStartMatch = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    const pool =
      cur.settings.packId === "all"
        ? allTracks
        : allTracks.filter((t) => t.pack_id === cur.settings.packId);
    if (pool.length < 2) return;
    setPrivateMemos({});
    try {
      sessionStorage.removeItem(`tc_memos_${roomCode}`);
    } catch {
      // ignore
    }
    commitState(startGameMatch(cur, pool), true);
  }, [allTracks, commitState, roomCode]);

  const handleBeginListening = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    commitState(beginListeningPhase(cur), true);
  }, [commitState]);

  const handleFinishListening = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    commitState(finishListeningPhase(cur), true);
  }, [commitState]);

  const handleBeginRecording = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    commitState(beginRecordingPhase(cur), true);
  }, [commitState]);

  const handleSubmitVoiceClip = useCallback(
    (clip: VoiceClipInfo) => {
      const cur = stateRef.current;
      if (!cur) return;
      commitState(submitVoiceClipAndAdvance(cur, clip), true);
    },
    [commitState]
  );

  const handleAssignSlot = useCallback(
    (label: string, targetIndex: number) => {
      const cur = stateRef.current;
      if (!cur) return;
      commitState(assignTapeToSlot(cur, label, targetIndex), true);
    },
    [commitState]
  );

  const handleSwapSlots = useCallback(
    (idxA: number, idxB: number) => {
      const cur = stateRef.current;
      if (!cur) return;
      commitState(swapSlotPositions(cur, idxA, idxB), true);
    },
    [commitState]
  );

  const handleClearSlot = useCallback(
    (slotIndex: number) => {
      const cur = stateRef.current;
      if (!cur) return;
      commitState(clearSlotPosition(cur, slotIndex), true);
    },
    [commitState]
  );

  const handleConfirmRound = useCallback(
    (allowAutoFillOnTimeout = false) => {
      const cur = stateRef.current;
      if (!cur) return;
      commitState(confirmRoundAndAdvance(cur, allowAutoFillOnTimeout), true);
    },
    [commitState]
  );

  const handleSubmitFinal = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) return;
    commitState(submitFinalRanking(cur, privateMemos), true);
  }, [commitState, privateMemos]);

  const handleAdvanceReveal = useCallback(
    (revealAll = false) => {
      const cur = stateRef.current;
      if (!cur) return;
      commitState(advanceRevealStep(cur, revealAll), true);
    },
    [commitState]
  );

  const handleRematch = useCallback(
    (shouldSwap: boolean) => {
      const cur = stateRef.current;
      if (!cur) return;
      setPrivateMemos({});
      try {
        sessionStorage.removeItem(`tc_memos_${roomCode}`);
      } catch {
        // ignore
      }
      commitState(returnToLobby(cur, shouldSwap), true);
    },
    [commitState, roomCode]
  );

  return {
    roomState,
    roomFull,
    channelReady,
    onlineIds,
    me,
    peer,
    peerOnline,
    privateMemos,
    setMemoForTape,
    actions: {
      toggleReady: handleToggleReady,
      swapRoles: handleSwapRoles,
      updateSettings: handleUpdateSettings,
      startMatch: handleStartMatch,
      beginListening: handleBeginListening,
      finishListening: handleFinishListening,
      beginRecording: handleBeginRecording,
      submitVoiceClip: handleSubmitVoiceClip,
      assignSlot: handleAssignSlot,
      swapSlots: handleSwapSlots,
      clearSlot: handleClearSlot,
      confirmRound: handleConfirmRound,
      submitFinal: handleSubmitFinal,
      advanceReveal: handleAdvanceReveal,
      rematch: handleRematch,
    },
  };
}
