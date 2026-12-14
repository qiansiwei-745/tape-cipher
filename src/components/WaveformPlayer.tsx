"use client";

import { useEffect, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";
import { Disc3, Pause, Play, Volume2 } from "lucide-react";

interface WaveformPlayerProps {
  url: string;
  accentColor?: string;
  /** Automatically play when mounted/enabled (used inside user-gesture-triggered Listening phase) */
  autoPlay?: boolean;
  /** Loop audio if track ends before listening window finishes */
  loop?: boolean;
  /** Lock manual scrubbing/controls (for strict memory listening mode) */
  lockedControls?: boolean;
  /** Called when audio actually starts playing (so countdown doesn't burn during buffering) */
  onPlaybackStart?: () => void;
  /** Called when track ends naturally (used when listenSeconds === 0 "完整播完一遍") */
  onEnded?: () => void;
  /** Compact mode for Admin/Reveal */
  compact?: boolean;
}

export function WaveformPlayer({
  url,
  accentColor = "#E85D2A",
  autoPlay = false,
  loop = false,
  lockedControls = false,
  onPlaybackStart,
  onEnded,
  compact = false,
}: WaveformPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;
  const onPlaybackStartRef = useRef(onPlaybackStart);
  onPlaybackStartRef.current = onPlaybackStart;
  const startedFiredRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [totalSec, setTotalSec] = useState(0);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !url) return;

    setReady(false);
    setPlaying(false);
    setLoadErr(null);
    setCurrentSec(0);
    setTotalSec(0);

    const ws = WaveSurfer.create({
      container,
      url,
      waveColor: "#CBBBA3",
      progressColor: accentColor,
      cursorColor: "#2A221B",
      cursorWidth: lockedControls ? 0 : 2,
      barWidth: compact ? 2 : 3,
      barGap: 2,
      barRadius: 3,
      height: compact ? 38 : 68,
      interact: !lockedControls,
      normalize: true,
    });

    wsRef.current = ws;

    ws.on("ready", (dur) => {
      setReady(true);
      setTotalSec(dur || 0);
      if (autoPlay) {
        ws.play().catch(() => {
          setLoadErr("浏览器阻止了自动播放，请点一下播放按钮");
        });
      }
    });

    ws.on("play", () => {
      setPlaying(true);
      setLoadErr(null);
      if (!startedFiredRef.current) {
        startedFiredRef.current = true;
        onPlaybackStartRef.current?.();
      }
    });

    ws.on("pause", () => {
      setPlaying(false);
    });

    ws.on("timeupdate", (t) => {
      setCurrentSec(t);
    });

    ws.on("finish", () => {
      if (loop) {
        ws.setTime(0);
        ws.play().catch(() => {});
      } else {
        setPlaying(false);
        onEndedRef.current?.();
      }
    });

    ws.on("error", () => {
      setLoadErr("波形加载失败，请检查网络或重试");
    });

    return () => {
      ws.destroy();
      wsRef.current = null;
    };
  }, [url, accentColor, autoPlay, loop, lockedControls, compact]);

  const togglePlay = () => {
    const ws = wsRef.current;
    if (!ws || !ready) return;
    if (lockedControls && playing) return;
    ws.playPause().catch(() => {});
  };

  return (
    <div
      className={`rounded-xl border-2 border-[#2A221B] bg-[#FFFDF8] ${
        compact ? "p-2.5" : "p-4"
      }`}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          disabled={!ready || (lockedControls && playing)}
          className={`console-btn flex shrink-0 items-center justify-center rounded-full text-white ${
            compact ? "h-9 w-9" : "h-12 w-12"
          }`}
          style={{ backgroundColor: accentColor }}
          aria-label={playing ? "暂停" : "播放"}
        >
          {playing ? (
            <Pause className={compact ? "h-4 w-4" : "h-5 w-5"} />
          ) : (
            <Play className={`${compact ? "h-4 w-4" : "h-5 w-5"} translate-x-0.5`} />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div ref={containerRef} className="w-full" />
          {!ready && !loadErr && (
            <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#685B4E]">
              <Disc3 className="h-3.5 w-3.5 animate-spin" />
              正在加载磁带音轨...
            </div>
          )}
          {loadErr && (
            <p className="mt-1 text-xs font-semibold text-[#C83E1D]">{loadErr}</p>
          )}
        </div>

        <div className="hidden shrink-0 flex-col items-end font-mono text-xs font-bold text-[#685B4E] sm:flex">
          <span className="flex items-center gap-1 text-[#221C17]">
            <Volume2 className="h-3.5 w-3.5" style={{ color: accentColor }} />
            {currentSec.toFixed(1)}s
          </span>
          <span className="text-[11px] opacity-75">
            / {totalSec > 0 ? `${totalSec.toFixed(1)}s` : "--"}
          </span>
        </div>
      </div>
    </div>
  );
}
