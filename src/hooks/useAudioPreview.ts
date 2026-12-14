"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface PendingCompareNext {
  key: string;
  originalUrl: string;
}

function withRetryParam(url: string, attempt: number): string {
  if (attempt <= 0) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}_r=${attempt}_${Date.now()}`;
}

/**
 * Single-instance native HTML5 Audio controller optimized for iOS Safari & Android Chrome.
 * - Avoids `crossOrigin="anonymous"` to prevent Safari CORS-Range cache failures.
 * - Automatically retries up to 2 times on transient mobile network errors.
 * - Supports one-click sequential comparison playback: Voice Clip -> Original Track.
 */
export function useAudioPreview() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentUrlRef = useRef<string>("");
  const retryCountRef = useRef<number>(0);
  const compareNextRef = useRef<PendingCompareNext | null>(null);

  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [compareStep, setCompareStep] = useState<"voice" | "original" | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0); // 0..1
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "none";
    audio.setAttribute("playsinline", "true");
    audio.setAttribute("webkit-playsinline", "true");
    audioRef.current = audio;

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime || 0);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
        setProgress(Math.min(1, audio.currentTime / audio.duration));
      }
    };

    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };

    const onEnded = () => {
      // If we're in a compare sequence (Voice -> Original), auto-chain to Original!
      const nextCompare = compareNextRef.current;
      if (nextCompare) {
        compareNextRef.current = null;
        currentUrlRef.current = nextCompare.originalUrl;
        retryCountRef.current = 0;
        setCompareStep("original");
        setProgress(0);
        setCurrentTime(0);
        setDuration(0);
        audio.src = nextCompare.originalUrl;
        audio.currentTime = 0;
        audio.play().catch(() => {
          setIsPlaying(false);
          setCompareStep(null);
          setError("连播原声被浏览器拦截，请点击原声按钮手动播放");
        });
        return;
      }

      setIsPlaying(false);
      setCompareStep(null);
      setProgress(0);
      setCurrentTime(0);
      setActiveKey(null);
    };

    const onPause = () => {
      setIsPlaying(false);
    };

    const onPlay = () => {
      setIsPlaying(true);
      setError(null);
    };

    const onError = () => {
      const baseUrl = currentUrlRef.current;
      if (!baseUrl) return;
      if (retryCountRef.current < 2) {
        retryCountRef.current += 1;
        audio.src = withRetryParam(baseUrl, retryCountRef.current);
        audio.load();
        audio.play().catch(() => {
          setIsPlaying(false);
          setError("音频加载受阻，请点一下重试");
        });
        return;
      }
      setIsPlaying(false);
      setCompareStep(null);
      compareNextRef.current = null;
      setError("音频加载失败，请点按钮重试");
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("error", onError);

    return () => {
      audio.pause();
      currentUrlRef.current = "";
      audio.src = "";
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("error", onError);
    };
  }, []);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    compareNextRef.current = null;
    currentUrlRef.current = "";
    retryCountRef.current = 0;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setIsPlaying(false);
    setCompareStep(null);
    setActiveKey(null);
    setProgress(0);
    setCurrentTime(0);
    setError(null);
  }, []);

  const togglePlay = useCallback(
    (key: string, url: string) => {
      const audio = audioRef.current;
      if (!audio || !url) return;

      compareNextRef.current = null;
      setCompareStep(null);

      if (activeKey === key && currentUrlRef.current === url) {
        if (audio.paused) {
          audio.play().catch(() => {
            setError("浏览器拦截了播放，请再点一次");
          });
        } else {
          audio.pause();
        }
        return;
      }

      setError(null);
      setActiveKey(key);
      setProgress(0);
      setCurrentTime(0);
      setDuration(0);
      currentUrlRef.current = url;
      retryCountRef.current = 0;

      audio.pause();
      audio.src = url;
      audio.currentTime = 0;
      audio.play().catch(() => {
        setIsPlaying(false);
        setError("浏览器拦截了播放，请再点一次");
      });
    },
    [activeKey]
  );

  const playCompareSequence = useCallback(
    (key: string, voiceUrl: string, originalUrl: string) => {
      const audio = audioRef.current;
      if (!audio || !voiceUrl || !originalUrl) return;

      if (activeKey === key && isPlaying) {
        stop();
        return;
      }

      setError(null);
      setActiveKey(key);
      setCompareStep("voice");
      setProgress(0);
      setCurrentTime(0);
      setDuration(0);
      currentUrlRef.current = voiceUrl;
      retryCountRef.current = 0;
      compareNextRef.current = { key, originalUrl };

      audio.pause();
      audio.src = voiceUrl;
      audio.currentTime = 0;
      audio.play().catch(() => {
        compareNextRef.current = null;
        setCompareStep(null);
        setIsPlaying(false);
        setError("浏览器拦截了连播，请再点一次");
      });
    },
    [activeKey, isPlaying, stop]
  );

  return {
    activeKey,
    compareStep,
    isPlaying,
    progress,
    currentTime,
    duration,
    error,
    togglePlay,
    playCompareSequence,
    stop,
  };
}
