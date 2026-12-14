import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Pack, Track, TrackWithUrl } from "./types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!cachedClient) {
    if (!supabaseUrl || !supabasePublishableKey) {
      throw new Error(
        "缺少 Supabase 环境变量：请配置 NEXT_PUBLIC_SUPABASE_URL 和 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"
      );
    }
    cachedClient = createClient(supabaseUrl, supabasePublishableKey, {
      realtime: {
        params: {
          eventsPerSecond: 20,
        },
      },
    });
  }
  return cachedClient;
}

export function getAudioPublicUrl(storagePath: string): string {
  const client = getSupabaseClient();
  const { data } = client.storage.from("audio-tracks").getPublicUrl(storagePath);
  return data.publicUrl;
}

export async function fetchLibrary(): Promise<{
  packs: Pack[];
  tracks: TrackWithUrl[];
}> {
  const client = getSupabaseClient();
  const [packsRes, tracksRes] = await Promise.all([
    client.from("packs").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true }),
    client.from("tracks").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true }),
  ]);

  if (packsRes.error) {
    throw new Error(`加载曲包失败：${packsRes.error.message}`);
  }
  if (tracksRes.error) {
    throw new Error(`加载音频失败：${tracksRes.error.message}`);
  }

  const packs = (packsRes.data ?? []) as Pack[];
  const tracks = ((tracksRes.data ?? []) as Track[]).map((t) => ({
    ...t,
    publicUrl: getAudioPublicUrl(t.storage_path),
  }));

  return { packs, tracks };
}

export function getEdgeFunctionUrl(name: string): string {
  return `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/${name}`;
}
