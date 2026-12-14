export interface Pack {
  id: number;
  slug: string;
  name: string;
  description: string;
  accent_color: string;
  is_default: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Track {
  id: number;
  pack_id: number;
  title: string;
  storage_path: string;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  duration_seconds: number | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface TrackWithUrl extends Track {
  publicUrl: string;
}

export type Role = "transmitter" | "tuner";
export type VoiceMode = "webrtc" | "external";
export type ListenDurationOption = 10 | 15 | 30 | 0; // 0 = full track once
export type RoundTimeLimitOption = 0 | 30 | 45 | 60 | 90; // 0 = unlimited

export interface GameSettings {
  packId: number | "all";
  roundCount: number;
  listenSeconds: ListenDurationOption;
  describeLimitSeconds: RoundTimeLimitOption;
  voiceMode: VoiceMode;
}

export type MicStatus =
  | "live"
  | "muted_manual"
  | "muted_listening"
  | "muted_previewing"
  | "external"
  | "connecting"
  | "off";

export interface PlayerInfo {
  id: string;
  name: string;
  role: Role;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  micStatus: MicStatus;
}

export interface PoolTape {
  label: string;
  trackId: number;
  color: string;
}

export type GameStatus = "lobby" | "playing" | "final_review" | "revealing";
export type RoundPhase = "ready_to_listen" | "listening" | "describing";

export interface RoomState {
  code: string;
  version: number;
  status: GameStatus;
  settings: GameSettings;
  players: PlayerInfo[];
  currentRound: number; // 1-indexed
  roundPhase: RoundPhase;
  listenStartedAt: number | null;
  describeStartedAt: number | null;
  matchStartedAt: number | null;
  matchEndedAt: number | null;
  roundTrackIds: number[];
  poolTapes: PoolTape[];
  slots: (string | null)[]; // index 0 => slot #01, value => PoolTape.label
  revealIndex: number; // 0..roundCount
  submittedMemos: Record<string, string>; // label -> memo (shared only on reveal)
}

export interface RoundRevealItem {
  roundNumber: number;
  expectedTrack: TrackWithUrl | undefined;
  chosenLabel: string | null;
  chosenTrack: TrackWithUrl | undefined;
  chosenColor: string;
  memo: string;
  isCorrect: boolean;
}

export interface WebRtcSignalPayload {
  from: string;
  to: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}
