"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Single-instance audio preview controller for the Tuner's cassette rack
 * and the Reveal comparison player. Guarantees only one preview plays at a time
 * and exposes `isPlaying` so WebRTC can auto-mute the Tuner's mic to prevent speaker bleed.
 */
export function useAudioPreview() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0); // 0..1
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "none";
    audio.crossOrigin = "anonymous";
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
      setIsPlaying(false);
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
      setIsPlaying(false);
      setError("音频加载失败，请重试");
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("error", onError);

    return () => {
      audio.pause();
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
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    setIsPlaying(false);
    setActiveKey(null);
    setProgress(0);
    setCurrentTime(0);
  }, []);

  const togglePlay = useCallback(
    async (key: string, url: string) => {
      const audio = audioRef.current;
      if (!audio) return;

      if (activeKey === key) {
        if (audio.paused) {
          try {
            await audio.play();
          } catch {
            setError("浏览器拦截了播放，请再点一次");
          }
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
      audio.pause();
      audio.src = url;
      audio.currentTime = 0;
      try {
        await audio.play();
      } catch {
        setIsPlaying(false);
        setError("浏览器拦截了播放，请再点一次");
      }
    },
    [activeKey]
  );

  return {
    activeKey,
    isPlaying,
    progress,
    currentTime,
    duration,
    error,
    togglePlay,
    stop,
  };
}
