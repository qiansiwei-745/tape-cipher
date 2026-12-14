import { getEdgeFunctionUrl, getSupabaseClient } from "./supabase";
import type { Pack, Track } from "./types";

const ADMIN_TOKEN_STORAGE_KEY = "tape_cipher_admin_token";

export function getStoredAdminToken(): string {
  if (typeof window === "undefined") return "";
  return sessionStorage.getItem(ADMIN_TOKEN_STORAGE_KEY) ?? "";
}

export function setStoredAdminToken(token: string) {
  if (typeof window === "undefined") return;
  if (token) {
    sessionStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
  } else {
    sessionStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
  }
}

async function callAdminApi<T>(
  body: Record<string, unknown>,
  token?: string
): Promise<T> {
  const url = getEdgeFunctionUrl("admin-library");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const authToken = token ?? getStoredAdminToken();
  if (authToken) {
    headers["x-admin-token"] = authToken;
  }

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data;
}

export async function adminLogin(passcode: string): Promise<{ token: string; expiresAt: number }> {
  const res = await callAdminApi<{ ok: true; token: string; expiresAt: number }>(
    { action: "login", passcode },
    ""
  );
  setStoredAdminToken(res.token);
  return { token: res.token, expiresAt: res.expiresAt };
}

export async function adminVerifySession(): Promise<boolean> {
  const token = getStoredAdminToken();
  if (!token) return false;
  try {
    await callAdminApi<{ ok: true }>({ action: "verify" }, token);
    return true;
  } catch {
    setStoredAdminToken("");
    return false;
  }
}

export async function adminCreatePack(payload: {
  name: string;
  description: string;
  accent_color: string;
}): Promise<Pack> {
  const res = await callAdminApi<{ ok: true; pack: Pack }>({
    action: "create_pack",
    ...payload,
  });
  return res.pack;
}

export async function adminUpdatePack(payload: {
  id: number;
  name?: string;
  description?: string;
  accent_color?: string;
  is_default?: boolean;
}): Promise<Pack> {
  const res = await callAdminApi<{ ok: true; pack: Pack }>({
    action: "update_pack",
    ...payload,
  });
  return res.pack;
}

export async function adminDeletePack(id: number): Promise<void> {
  await callAdminApi<{ ok: true }>({ action: "delete_pack", id });
}

export async function adminUploadTrackFile(params: {
  packId: number;
  file: File;
  title: string;
  durationSeconds: number | null;
}): Promise<Track> {
  const { packId, file, title, durationSeconds } = params;
  const { storagePath, token } = await callAdminApi<{
    ok: true;
    storagePath: string;
    signedUrl: string;
    token: string;
  }>({
    action: "create_upload_url",
    pack_id: packId,
    filename: file.name,
    mime_type: file.type || "audio/mp4",
  });

  const supabase = getSupabaseClient();
  const { error: uploadErr } = await supabase.storage
    .from("audio-tracks")
    .uploadToSignedUrl(storagePath, token, file, {
      contentType: file.type || inferAudioMimeType(file.name),
    });

  if (uploadErr) {
    throw new Error(`音频文件上传失败：${uploadErr.message}`);
  }

  const res = await callAdminApi<{ ok: true; track: Track }>({
    action: "create_track",
    pack_id: packId,
    title,
    storage_path: storagePath,
    original_filename: file.name,
    mime_type: file.type || inferAudioMimeType(file.name),
    file_size_bytes: file.size,
    duration_seconds: durationSeconds,
  });

  return res.track;
}

export async function adminUpdateTrack(payload: {
  id: number;
  title?: string;
  pack_id?: number;
}): Promise<Track> {
  const res = await callAdminApi<{ ok: true; track: Track }>({
    action: "update_track",
    ...payload,
  });
  return res.track;
}

export async function adminDeleteTrack(id: number): Promise<void> {
  await callAdminApi<{ ok: true }>({ action: "delete_track", id });
}

export function cleanDefaultTrackTitle(filename: string): string {
  return filename
    .replace(/\.[^.]+$/, "")
    .replace(/^(\d+秒[_\-\s]*)+/u, "")
    .trim() || filename.replace(/\.[^.]+$/, "");
}

export function inferAudioMimeType(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "m4a":
      return "audio/mp4";
    case "mp3":
      return "audio/mpeg";
    case "wav":
      return "audio/wav";
    case "ogg":
      return "audio/ogg";
    case "webm":
      return "audio/webm";
    case "aac":
      return "audio/aac";
    case "flac":
      return "audio/flac";
    default:
      return "audio/mp4";
  }
}

export function readAudioFileDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = "metadata";
    const cleanup = () => {
      URL.revokeObjectURL(url);
    };
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null;
      cleanup();
      resolve(dur ? Math.round(dur * 100) / 100 : null);
    };
    audio.onerror = () => {
      cleanup();
      resolve(null);
    };
    audio.src = url;
  });
}
