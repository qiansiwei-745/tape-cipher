"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Disc3,
  Headphones,
  Library,
  Mic,
  Plus,
  Radio,
  Shuffle,
  Sparkles,
} from "lucide-react";
import { fetchLibrary } from "@/lib/supabase";
import { generateRoomCode, normalizeRoomCode } from "@/lib/game-engine";

const FUN_NICKNAMES = [
  "磁带猎手",
  "调频阿猫",
  "口哨大王",
  "木鱼节奏师",
  "留声机拍档",
  "声波侦探",
  "复古Walkman",
  "节拍小能手",
];

function pickRandomNickname(): string {
  return FUN_NICKNAMES[Math.floor(Math.random() * FUN_NICKNAMES.length)];
}

export default function HomePage() {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [joinInput, setJoinInput] = useState("");
  const [stats, setStats] = useState<{ packs: number; tracks: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("tc_nickname");
      setNickname(saved || pickRandomNickname());
    } catch {
      setNickname(pickRandomNickname());
    }

    fetchLibrary()
      .then(({ packs, tracks }) => {
        setStats({ packs: packs.length, tracks: tracks.length });
      })
      .catch(() => {
        // Non-blocking on home
      });
  }, []);

  const persistNickname = (raw: string): string => {
    const clean = raw.trim().slice(0, 16) || pickRandomNickname();
    setNickname(clean);
    try {
      localStorage.setItem("tc_nickname", clean);
    } catch {
      // ignore
    }
    return clean;
  };

  const handleCreateRoom = () => {
    setError(null);
    persistNickname(nickname);
    const code = generateRoomCode(6);
    router.push(`/room/?code=${code}`);
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Allow pasting full URL (?code=... or /room/...) or plain room code
    let candidate = joinInput.trim();
    const queryMatch = candidate.match(/[?&]code=([A-Za-z0-9]+)/i);
    const pathMatch = candidate.match(/\/room\/([A-Za-z0-9]+)/i);
    if (queryMatch) {
      candidate = queryMatch[1];
    } else if (pathMatch) {
      candidate = pathMatch[1];
    }
    const code = normalizeRoomCode(candidate);
    if (code.length < 4) {
      setError("请输入有效的 6 位房间号（或粘贴邀请链接）");
      return;
    }

    persistNickname(nickname);
    router.push(`/room/?code=${code}`);
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-5xl flex-col px-4 py-6 sm:px-6 sm:py-10">
      {/* Top Bar */}
      <header className="flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#2A221B] bg-[#E85D2A] text-white shadow-[2.5px_2.5px_0px_#2A221B]">
            <Disc3 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-lg font-black leading-none tracking-tight text-[#221C17]">
              磁带暗号
            </p>
            <p className="mt-0.5 font-mono text-[10px] font-bold tracking-widest text-[#685B4E] uppercase">
              TAPE CIPHER · CO-OP AUDIO
            </p>
          </div>
        </div>

        <Link
          href="/admin"
          className="console-btn inline-flex items-center gap-1.5 rounded-xl bg-[#FFFDF8] px-3.5 py-2 text-xs font-bold text-[#221C17]"
        >
          <Library className="h-4 w-4 text-[#2A8C82]" />
          曲库管理 / 上传音频
        </Link>
      </header>

      {/* Hero Section */}
      <main className="mt-8 flex-1 space-y-8 sm:mt-12">
        <section className="console-deck relative overflow-hidden rounded-3xl p-6 sm:p-9">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <div className="inline-flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#2A221B] bg-[#D99B26] px-3 py-0.5 text-xs font-black text-[#221C17]">
                  <Radio className="h-3.5 w-3.5" />
                  限时录制传音 · 苹果安卓互通
                </span>
                {stats && (
                  <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#2A221B] bg-[#FFFDF8] px-3 py-0.5 font-mono text-xs font-bold text-[#221C17]">
                    {stats.packs} 个曲包 · {stats.tracks} 盘磁带就绪
                  </span>
                )}
              </div>

              <h1 className="mt-4 text-3xl font-black leading-tight text-[#221C17] sm:text-5xl">
                盲听封存，限时传音
                <span className="mt-1 block text-[#E85D2A]">把十盘磁带排回原位</span>
              </h1>

              <p className="mt-3.5 text-sm leading-relaxed font-medium text-[#5C5045] sm:text-base">
                <strong>传声员</strong>限时盲听原声、录下唯一一条限时传音发给搭档；
                <strong>调音师</strong>当轮反复重听传音、在匿名磁带池里边试听边记便签排号。十轮结束全部解封，一键连播对比“传声员录音 vs 真实原声”！
              </p>
            </div>

            {/* Decorative Retro Cassette Visual */}
            <div className="mx-auto w-full max-w-[280px] shrink-0 lg:mx-0">
              <div className="console-card rounded-2xl p-3 rotate-1">
                <div className="flex items-center justify-between rounded-t-xl border-2 border-[#2A221B] bg-[#E85D2A] px-3 py-2 text-white">
                  <span className="font-mono text-xs font-black tracking-wider">SIDE A · 15S</span>
                  <span className="rounded bg-[#221C17] px-1.5 py-0.5 font-mono text-[10px] font-bold">
                    #01–#10
                  </span>
                </div>
                <div className="rounded-b-xl border-x-2 border-b-2 border-[#2A221B] bg-[#FAF5EB] p-4">
                  <div className="flex items-center justify-between rounded-xl border-2 border-[#2A221B] bg-[#221C17] px-5 py-3">
                    <div className="animate-reel flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#F6F0E4] bg-[#E85D2A]">
                      <div className="h-2.5 w-2.5 rounded-full bg-[#221C17]" />
                    </div>
                    <div className="flex h-6 items-end gap-1">
                      <span className="eq-bar h-full w-1.5 rounded-full bg-[#F6C85F]" />
                      <span className="eq-bar eq-bar-2 h-full w-1.5 rounded-full bg-[#2A8C82]" />
                      <span className="eq-bar eq-bar-3 h-full w-1.5 rounded-full bg-[#E85D2A]" />
                      <span className="eq-bar eq-bar-4 h-full w-1.5 rounded-full bg-[#F6C85F]" />
                    </div>
                    <div className="animate-reel flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#F6F0E4] bg-[#2A8C82]">
                      <div className="h-2.5 w-2.5 rounded-full bg-[#221C17]" />
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between font-mono text-[11px] font-bold text-[#685B4E]">
                    <span>CO-OP HI-FI</span>
                    <span>STEREO</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Nickname Input Strip */}
          <div className="mt-6 rounded-2xl border-2 border-[#2A221B] bg-[#FFFDF8] p-3.5 sm:p-4">
            <label className="block text-xs font-bold text-[#685B4E]">
              你的代号（昵称，无需注册登录）
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={16}
                placeholder="输入一个好玩的名字..."
                className="w-full rounded-xl border-2 border-[#2A221B] bg-[#FAF5EB] px-3.5 py-2.5 text-sm font-bold text-[#221C17] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setNickname(pickRandomNickname())}
                className="console-btn flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EFE6D5] text-[#221C17]"
                title="随机换个代号"
                aria-label="随机换个代号"
              >
                <Shuffle className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Create / Join Room Actions */}
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Create Room */}
            <div className="console-card-sm flex flex-col justify-between rounded-2xl p-5">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-black text-[#221C17]">
                  <Plus className="h-5 w-5 text-[#E85D2A]" />
                  创建双人房间
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#685B4E]">
                  生成 6 位专属房间号与邀请链接，自选曲包、轮数与听原声时长，默认自动开启内置防串音语音。
                </p>
              </div>
              <button
                type="button"
                onClick={handleCreateRoom}
                className="console-btn mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E85D2A] px-5 py-3 text-sm font-black text-white"
              >
                立即开房录制
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {/* Join Room */}
            <form
              onSubmit={handleJoinRoom}
              className="console-card-sm flex flex-col justify-between rounded-2xl p-5"
            >
              <div>
                <h2 className="flex items-center gap-2 text-lg font-black text-[#221C17]">
                  <Headphones className="h-5 w-5 text-[#2A8C82]" />
                  加入搭档房间
                </h2>
                <p className="mt-1 text-xs text-[#685B4E]">
                  输入 6 位房间号，或直接粘贴搭档发来的邀请链接：
                </p>
                <input
                  type="text"
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value)}
                  placeholder="例如：K7M9P2"
                  className="mt-3 w-full rounded-xl border-2 border-[#2A221B] bg-[#FAF5EB] px-3.5 py-2.5 font-mono text-sm font-black tracking-widest text-[#221C17] uppercase placeholder:font-sans placeholder:tracking-normal placeholder:font-medium focus:bg-white focus:outline-none"
                />
                {error && <p className="mt-1.5 text-xs font-bold text-[#C83E1D]">{error}</p>}
              </div>
              <button
                type="submit"
                className="console-btn mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2A8C82] px-5 py-3 text-sm font-black text-white"
              >
                加入房间
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </section>

        {/* 3-Step Rules Strip */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="console-card-sm rounded-2xl p-4">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 border-[#2A221B] bg-[#E85D2A] text-white">
              <Mic className="h-4 w-4" />
            </span>
            <h3 className="mt-3 text-sm font-black text-[#221C17]">1. 盲听原声 · 限时一录定音</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#685B4E]">
              传声员先限时盲听原声并封存，再点击开始录制最长 15 秒传音（解放双手拍手打节拍），每轮仅 1 次机会直发对方。
            </p>
          </div>

          <div className="console-card-sm rounded-2xl p-4">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 border-[#2A221B] bg-[#2A8C82] text-white">
              <Headphones className="h-4 w-4" />
            </span>
            <h3 className="mt-3 text-sm font-black text-[#221C17]">2. 当轮重听 · 便签换位</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#685B4E]">
              调音师本轮内可反复听传音并试听匿名磁带（A–J）排号，进下轮前传音即封存，后续换位全靠你的私人便签！
            </p>
          </div>

          <div className="console-card-sm rounded-2xl p-4">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 border-[#2A221B] bg-[#D99B26] text-[#221C17]">
              <Sparkles className="h-4 w-4" />
            </span>
            <h3 className="mt-3 text-sm font-black text-[#221C17]">3. 原声传音 · 爆笑连播对比</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#685B4E]">
              全部轮次排满后解封所有传音，支持一键连播“传音 → 原声”三方对比，名场面还能直接下载 MP3 留念！
            </p>
          </div>
        </section>
      </main>

      <footer className="mt-10 text-center text-xs text-[#8A7B6A]">
        《磁带暗号》· 建议佩戴耳机以获得最佳听音与语音体验
      </footer>
    </div>
  );
}
