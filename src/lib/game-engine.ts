import type {
  GameSettings,
  PlayerInfo,
  PoolTape,
  Role,
  RoomState,
  RoundRevealItem,
  TrackWithUrl,
  VoiceClipInfo,
} from "./types";

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const TAPE_COLORS = [
  "#E85D2A", // Vintage Vermilion
  "#2A8C82", // Studio Teal
  "#D99B26", // Warm Mustard
  "#C84B6E", // Berry Tape
  "#3B6EB5", // Cobalt Deck
  "#6B8E4E", // Olive Synth
  "#B55D3C", // Terracotta
  "#7C5BA6", // Cassette Plum
  "#2F7D9E", // Ocean Analog
  "#D16B3A", // Amber Oxide
  "#4E7E6C", // Sage Reel
  "#A9527A", // Rose Stereo
];

export const DEFAULT_SETTINGS: GameSettings = {
  packId: "all",
  roundCount: 10,
  listenSeconds: 15,
  recordMaxSeconds: 15,
  describeLimitSeconds: 0,
  voiceMode: "recorded",
};

export function generateRoomCode(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let code = "";
  for (let i = 0; i < length; i++) {
    code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
}

export function getTapeLabel(index: number): string {
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  if (index < letters.length) return letters[index];
  const prefix = letters[Math.floor(index / letters.length) - 1] ?? "Z";
  return `${prefix}${letters[index % letters.length]}`;
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createInitialRoomState(
  code: string,
  host: Pick<PlayerInfo, "id" | "name">,
  defaultPackId: number | "all"
): RoomState {
  return {
    code,
    version: 1,
    status: "lobby",
    settings: {
      ...DEFAULT_SETTINGS,
      packId: defaultPackId,
    },
    players: [
      {
        id: host.id,
        name: host.name,
        role: "transmitter",
        ready: false,
        isHost: true,
        connected: true,
      },
    ],
    currentRound: 1,
    roundPhase: "ready_to_listen",
    listenStartedAt: null,
    recordStartedAt: null,
    describeStartedAt: null,
    matchStartedAt: null,
    matchEndedAt: null,
    roundTrackIds: [],
    poolTapes: [],
    slots: [],
    voiceClips: {},
    revealIndex: 0,
    submittedMemos: {},
  };
}

export function bumpVersion(state: RoomState, patch: Partial<RoomState>): RoomState {
  return {
    ...state,
    ...patch,
    version: state.version + 1,
  };
}

export function upsertPlayerInRoom(
  state: RoomState,
  incoming: Pick<PlayerInfo, "id" | "name">
): { state: RoomState; joined: boolean; full: boolean } {
  const existing = state.players.find((p) => p.id === incoming.id);
  if (existing) {
    const players = state.players.map((p) =>
      p.id === incoming.id
        ? { ...p, name: incoming.name || p.name, connected: true }
        : p
    );
    return { state: bumpVersion(state, { players }), joined: true, full: false };
  }

  if (state.players.length >= 2) {
    return { state, joined: false, full: true };
  }

  const takenRole = state.players[0]?.role;
  const role: Role = takenRole === "transmitter" ? "tuner" : "transmitter";
  const nextPlayer: PlayerInfo = {
    id: incoming.id,
    name: incoming.name,
    role,
    ready: false,
    isHost: state.players.length === 0,
    connected: true,
  };

  return {
    state: bumpVersion(state, { players: [...state.players, nextPlayer] }),
    joined: true,
    full: false,
  };
}

export function swapPlayerRoles(state: RoomState): RoomState {
  const players = state.players.map((p) => ({
    ...p,
    role: (p.role === "transmitter" ? "tuner" : "transmitter") as Role,
    ready: false,
  }));
  return bumpVersion(state, { players });
}

export function updateRoomSettings(
  state: RoomState,
  partial: Partial<GameSettings>
): RoomState {
  const keys = Object.keys(partial) as (keyof GameSettings)[];
  const onlyVoiceModeChanged = keys.length === 1 && keys[0] === "voiceMode";
  const nextSettings = { ...state.settings, ...partial };

  // If switching voice mode mid-round while waiting to record, advance smoothly to guessing
  let nextPhase = state.roundPhase;
  let nextDescribeStartedAt = state.describeStartedAt;
  if (
    state.status === "playing" &&
    partial.voiceMode === "external" &&
    (state.roundPhase === "ready_to_record" || state.roundPhase === "recording_voice")
  ) {
    nextPhase = "guessing";
    nextDescribeStartedAt = Date.now();
  }

  return bumpVersion(state, {
    settings: nextSettings,
    roundPhase: nextPhase,
    describeStartedAt: nextDescribeStartedAt,
    players: onlyVoiceModeChanged
      ? state.players
      : state.players.map((p) => ({ ...p, ready: false })),
  });
}

export function setPlayerReady(
  state: RoomState,
  playerId: string,
  ready: boolean
): RoomState {
  const players = state.players.map((p) =>
    p.id === playerId ? { ...p, ready } : p
  );
  return bumpVersion(state, { players });
}

export function startGameMatch(
  state: RoomState,
  availableTracks: TrackWithUrl[]
): RoomState {
  if (availableTracks.length < 2) return state;

  const actualRounds = Math.max(
    2,
    Math.min(state.settings.roundCount, availableTracks.length)
  );

  // Sample N tracks without replacement
  const sampled = shuffleArray(availableTracks).slice(0, actualRounds);
  const roundTrackIds = sampled.map((t) => t.id);

  // Shuffle independently for the Tuner's anonymous tape rack
  const shuffledPool = shuffleArray(sampled);
  const poolTapes: PoolTape[] = shuffledPool.map((track, idx) => ({
    label: getTapeLabel(idx),
    trackId: track.id,
    color: TAPE_COLORS[idx % TAPE_COLORS.length],
  }));

  return bumpVersion(state, {
    status: "playing",
    settings: { ...state.settings, roundCount: actualRounds },
    currentRound: 1,
    roundPhase: "ready_to_listen",
    listenStartedAt: null,
    recordStartedAt: null,
    describeStartedAt: null,
    matchStartedAt: Date.now(),
    matchEndedAt: null,
    roundTrackIds,
    poolTapes,
    slots: Array<string | null>(actualRounds).fill(null),
    voiceClips: {},
    revealIndex: 0,
    submittedMemos: {},
  });
}

export function beginListeningPhase(state: RoomState): RoomState {
  if (state.status !== "playing" || state.roundPhase !== "ready_to_listen") {
    return state;
  }
  return bumpVersion(state, {
    roundPhase: "listening",
    listenStartedAt: Date.now(),
    recordStartedAt: null,
    describeStartedAt: null,
  });
}

export function finishListeningPhase(state: RoomState): RoomState {
  if (state.status !== "playing" || state.roundPhase !== "listening") {
    return state;
  }

  if (state.settings.voiceMode === "recorded") {
    return bumpVersion(state, {
      roundPhase: "ready_to_record",
      recordStartedAt: null,
      describeStartedAt: null,
    });
  }

  // External voice mode skips recording directly into guessing
  return bumpVersion(state, {
    roundPhase: "guessing",
    describeStartedAt: Date.now(),
  });
}

export function beginRecordingPhase(state: RoomState): RoomState {
  if (state.status !== "playing" || state.roundPhase !== "ready_to_record") {
    return state;
  }
  return bumpVersion(state, {
    roundPhase: "recording_voice",
    recordStartedAt: Date.now(),
  });
}

export function submitVoiceClipAndAdvance(
  state: RoomState,
  clip: VoiceClipInfo
): RoomState {
  if (
    state.status !== "playing" ||
    (state.roundPhase !== "ready_to_record" && state.roundPhase !== "recording_voice")
  ) {
    return state;
  }
  return bumpVersion(state, {
    voiceClips: {
      ...state.voiceClips,
      [clip.roundNumber]: clip,
    },
    roundPhase: "guessing",
    recordStartedAt: null,
    describeStartedAt: Date.now(),
  });
}

export function maxEditableSlotIndex(state: RoomState): number {
  if (state.status === "final_review") {
    return state.slots.length - 1;
  }
  if (state.status === "playing") {
    return Math.min(state.currentRound - 1, state.slots.length - 1);
  }
  return -1;
}

export function assignTapeToSlot(
  state: RoomState,
  label: string,
  targetIndex: number
): RoomState {
  const maxIdx = maxEditableSlotIndex(state);
  if (targetIndex < 0 || targetIndex > maxIdx) return state;

  const nextSlots = [...state.slots];
  const existingIndex = nextSlots.indexOf(label);
  const displacedLabel = nextSlots[targetIndex];

  if (existingIndex === targetIndex) return state;

  if (existingIndex >= 0) {
    nextSlots[existingIndex] = displacedLabel;
    nextSlots[targetIndex] = label;
  } else {
    nextSlots[targetIndex] = label;
  }

  return bumpVersion(state, { slots: nextSlots });
}

export function swapSlotPositions(
  state: RoomState,
  idxA: number,
  idxB: number
): RoomState {
  const maxIdx = maxEditableSlotIndex(state);
  if (idxA === idxB || idxA < 0 || idxB < 0 || idxA > maxIdx || idxB > maxIdx) {
    return state;
  }
  const nextSlots = [...state.slots];
  [nextSlots[idxA], nextSlots[idxB]] = [nextSlots[idxB], nextSlots[idxA]];
  return bumpVersion(state, { slots: nextSlots });
}

export function clearSlotPosition(state: RoomState, slotIndex: number): RoomState {
  const maxIdx = maxEditableSlotIndex(state);
  if (slotIndex < 0 || slotIndex > maxIdx || state.slots[slotIndex] === null) {
    return state;
  }
  const nextSlots = [...state.slots];
  nextSlots[slotIndex] = null;
  return bumpVersion(state, { slots: nextSlots });
}

export function confirmRoundAndAdvance(
  state: RoomState,
  allowAutoFillOnTimeout = false
): RoomState {
  if (state.status !== "playing" || state.roundPhase !== "guessing") {
    return state;
  }

  const slotIdx = state.currentRound - 1;
  const nextSlots = [...state.slots];

  if (!nextSlots[slotIdx]) {
    if (!allowAutoFillOnTimeout) return state;
    const used = new Set(nextSlots.filter(Boolean));
    const fallback = state.poolTapes.find((t) => !used.has(t.label));
    if (fallback) {
      nextSlots[slotIdx] = fallback.label;
    }
  }

  if (state.currentRound >= state.roundTrackIds.length) {
    return bumpVersion(state, {
      slots: nextSlots,
      status: "final_review",
      describeStartedAt: null,
    });
  }

  return bumpVersion(state, {
    slots: nextSlots,
    currentRound: state.currentRound + 1,
    roundPhase: "ready_to_listen",
    listenStartedAt: null,
    recordStartedAt: null,
    describeStartedAt: null,
  });
}

export function submitFinalRanking(
  state: RoomState,
  memos: Record<string, string>
): RoomState {
  if (state.status !== "final_review" && state.status !== "playing") return state;
  if (state.slots.some((s) => !s)) return state;

  return bumpVersion(state, {
    status: "revealing",
    matchEndedAt: Date.now(),
    revealIndex: 0,
    submittedMemos: memos,
  });
}

export function advanceRevealStep(state: RoomState, revealAll = false): RoomState {
  if (state.status !== "revealing") return state;
  const total = state.roundTrackIds.length;
  const nextIndex = revealAll ? total : Math.min(total, state.revealIndex + 1);
  if (nextIndex === state.revealIndex) return state;
  return bumpVersion(state, { revealIndex: nextIndex });
}

export function returnToLobby(state: RoomState, shouldSwapRoles: boolean): RoomState {
  const players = state.players.map((p) => ({
    ...p,
    role: shouldSwapRoles
      ? ((p.role === "transmitter" ? "tuner" : "transmitter") as Role)
      : p.role,
    ready: false,
  }));

  return bumpVersion(state, {
    status: "lobby",
    players,
    currentRound: 1,
    roundPhase: "ready_to_listen",
    listenStartedAt: null,
    recordStartedAt: null,
    describeStartedAt: null,
    matchStartedAt: null,
    matchEndedAt: null,
    roundTrackIds: [],
    poolTapes: [],
    slots: [],
    voiceClips: {},
    revealIndex: 0,
    submittedMemos: {},
  });
}

export function buildRevealSummary(
  state: RoomState,
  tracksById: Map<number, TrackWithUrl>
): {
  items: RoundRevealItem[];
  correctCount: number;
  totalCount: number;
  elapsedSeconds: number;
  rankTitle: string;
  rankSubtitle: string;
} {
  const tapeByLabel = new Map<string, PoolTape>();
  for (const tape of state.poolTapes) {
    tapeByLabel.set(tape.label, tape);
  }

  const items: RoundRevealItem[] = state.roundTrackIds.map((expectedId, idx) => {
    const roundNumber = idx + 1;
    const chosenLabel = state.slots[idx] ?? null;
    const chosenTape = chosenLabel ? tapeByLabel.get(chosenLabel) : undefined;
    const expectedTrack = tracksById.get(expectedId);
    const chosenTrack = chosenTape ? tracksById.get(chosenTape.trackId) : undefined;
    const isCorrect = Boolean(chosenTape && chosenTape.trackId === expectedId);

    return {
      roundNumber,
      expectedTrack,
      voiceClip: state.voiceClips?.[roundNumber],
      chosenLabel,
      chosenTrack,
      chosenColor: chosenTape?.color ?? "#8C8275",
      memo: chosenLabel ? state.submittedMemos[chosenLabel] ?? "" : "",
      isCorrect,
    };
  });

  const correctCount = items.filter((i) => i.isCorrect).length;
  const totalCount = items.length;
  const ratio = totalCount > 0 ? correctCount / totalCount : 0;

  let rankTitle = "脑波共振大师";
  let rankSubtitle = "你们俩的声带和耳朵之间一定拉了光纤！";
  if (ratio < 1 && ratio >= 0.8) {
    rankTitle = "金牌磁带搭档";
    rankSubtitle = "差一点点满分，已经是录音棚级默契了！";
  } else if (ratio >= 0.6) {
    rankTitle = "调频稳健拍档";
    rankSubtitle = "核心旋律都接住了，再换边练一局稳冲高分！";
  } else if (ratio >= 0.35) {
    rankTitle = "抽象拟声艺术家";
    rankSubtitle = "听的时候很清楚，一录传音怎么就跑偏了呢？";
  } else {
    rankTitle = "平行宇宙电台";
    rankSubtitle = "一个在发摩斯电码，一个在收外星信号，赶紧回听传音笑一会儿！";
  }

  const elapsedSeconds =
    state.matchStartedAt && state.matchEndedAt
      ? Math.max(1, Math.round((state.matchEndedAt - state.matchStartedAt) / 1000))
      : 0;

  return {
    items,
    correctCount,
    totalCount,
    elapsedSeconds,
    rankTitle,
    rankSubtitle,
  };
}

export function formatDurationMMSS(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
