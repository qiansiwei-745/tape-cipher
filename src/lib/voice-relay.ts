import { getEdgeFunctionUrl, getSupabaseClient } from "./supabase";
import type { VoiceClipInfo } from "./types";

interface RelayUploadResponse {
  ok: true;
  storagePath: string;
  token: string;
  signedUrl: string;
  publicUrl: string;
}

export async function uploadVoiceClip(params: {
  roomCode: string;
  roundNumber: number;
  blob: Blob;
  durationSeconds: number;
  ext: string;
  mimeType: string;
}): Promise<VoiceClipInfo> {
  const { roomCode, roundNumber, blob, durationSeconds, ext, mimeType } = params;
  const endpoint = getEdgeFunctionUrl("voice-relay");

  const relayRes = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "create_upload",
      roomCode,
      roundNumber,
      ext,
    }),
  });

  const relayData = (await relayRes.json().catch(() => ({}))) as RelayUploadResponse & {
    error?: string;
  };
  if (!relayRes.ok || !relayData.token || !relayData.storagePath) {
    throw new Error(relayData.error || `申请传音上传通道失败 (${relayRes.status})`);
  }

  const supabase = getSupabaseClient();
  const { error: uploadErr } = await supabase.storage
    .from("voice-clips")
    .uploadToSignedUrl(relayData.storagePath, relayData.token, blob, {
      contentType: mimeType,
    });

  if (uploadErr) {
    throw new Error(`上传传音音频失败：${uploadErr.message}`);
  }

  return {
    roundNumber,
    url: relayData.publicUrl,
    durationSeconds: Math.max(0.5, Math.round(durationSeconds * 10) / 10),
    mimeType,
    ext,
    createdAt: Date.now(),
  };
}
