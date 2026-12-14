"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useDropzone } from "react-dropzone";
import {
  Check,
  Disc3,
  Edit3,
  FolderPlus,
  Home,
  KeyRound,
  Loader2,
  LogOut,
  Pause,
  Play,
  Star,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { fetchLibrary } from "@/lib/supabase";
import {
  adminCreatePack,
  adminDeletePack,
  adminDeleteTrack,
  adminLogin,
  adminUpdatePack,
  adminUpdateTrack,
  adminUploadTrackFile,
  adminVerifySession,
  cleanDefaultTrackTitle,
  readAudioFileDuration,
  setStoredAdminToken,
} from "@/lib/admin-api";
import { useAudioPreview } from "@/hooks/useAudioPreview";
import type { Pack, TrackWithUrl } from "@/lib/types";

const PACK_COLORS = ["#E85D2A", "#2A8C82", "#D99B26", "#C84B6E", "#3B6EB5", "#6B8E4E", "#7C5BA6"];

interface UploadQueueItem {
  id: string;
  file: File;
  title: string;
  duration: number | null;
  status: "queued" | "uploading" | "done" | "error";
  error?: string;
}

export default function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [passcode, setPasscode] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [packs, setPacks] = useState<Pack[]>([]);
  const [tracks, setTracks] = useState<TrackWithUrl[]>([]);
  const [selectedPackId, setSelectedPackId] = useState<number | null>(null);
  const [loadingLib, setLoadingLib] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Create pack form
  const [newPackName, setNewPackName] = useState("");
  const [newPackDesc, setNewPackDesc] = useState("");
  const [newPackColor, setNewPackColor] = useState(PACK_COLORS[1]);
  const [creatingPack, setCreatingPack] = useState(false);

  // Upload queue
  const [uploadQueue, setUploadQueue] = useState<UploadQueueItem[]>([]);
  const [uploadingBatch, setUploadingBatch] = useState(false);

  // Inline track rename
  const [editingTrackId, setEditingTrackId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const audioPreview = useAudioPreview();

  const notify = (kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 3200);
  };

  const reloadLibrary = useCallback(async () => {
    setLoadingLib(true);
    try {
      const res = await fetchLibrary();
      setPacks(res.packs);
      setTracks(res.tracks);
      setSelectedPackId((prev) => {
        if (prev && res.packs.some((p) => p.id === prev)) return prev;
        return res.packs[0]?.id ?? null;
      });
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "加载曲库失败");
    } finally {
      setLoadingLib(false);
    }
  }, []);

  useEffect(() => {
    adminVerifySession()
      .then((ok) => {
        setAuthed(ok);
        if (ok) void reloadLibrary();
      })
      .finally(() => setCheckingAuth(false));
  }, [reloadLibrary]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setLoggingIn(true);
    try {
      await adminLogin(passcode);
      setAuthed(true);
      setPasscode("");
      await reloadLibrary();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "验证失败");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = () => {
    setStoredAdminToken("");
    setAuthed(false);
    audioPreview.stop();
  };

  const handleCreatePack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPackName.trim()) return;
    setCreatingPack(true);
    try {
      const pack = await adminCreatePack({
        name: newPackName.trim(),
        description: newPackDesc.trim(),
        accent_color: newPackColor,
      });
      setNewPackName("");
      setNewPackDesc("");
      await reloadLibrary();
      setSelectedPackId(pack.id);
      notify("ok", `已新建曲包「${pack.name}」`);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "创建曲包失败");
    } finally {
      setCreatingPack(false);
    }
  };

  const handleSetDefaultPack = async (pack: Pack) => {
    try {
      await adminUpdatePack({ id: pack.id, is_default: true });
      await reloadLibrary();
      notify("ok", `已将「${pack.name}」设为默认曲包`);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "设置失败");
    }
  };

  const handleDeletePack = async (pack: Pack) => {
    const count = tracks.filter((t) => t.pack_id === pack.id).length;
    if (
      !window.confirm(
        `确定删除曲包「${pack.name}」吗？该曲包下的 ${count} 盘磁带音频也会一并删除且不可恢复。`
      )
    ) {
      return;
    }
    try {
      await adminDeletePack(pack.id);
      await reloadLibrary();
      notify("ok", `已删除曲包「${pack.name}」`);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "删除失败");
    }
  };

  const onDropFiles = useCallback(async (acceptedFiles: File[]) => {
    const newItems: UploadQueueItem[] = await Promise.all(
      acceptedFiles.map(async (file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        title: cleanDefaultTrackTitle(file.name),
        duration: await readAudioFileDuration(file),
        status: "queued" as const,
      }))
    );
    setUploadQueue((prev) => [...prev, ...newItems]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: onDropFiles,
    accept: {
      "audio/*": [".m4a", ".mp3", ".wav", ".ogg", ".webm", ".aac", ".flac"],
    },
    maxSize: 20 * 1024 * 1024,
  });

  const handleUploadAll = async () => {
    if (!selectedPackId || uploadQueue.length === 0) return;
    setUploadingBatch(true);
    let successCount = 0;

    for (const item of uploadQueue) {
      if (item.status === "done") continue;
      setUploadQueue((prev) =>
        prev.map((q) => (q.id === item.id ? { ...q, status: "uploading", error: undefined } : q))
      );

      try {
        await adminUploadTrackFile({
          packId: selectedPackId,
          file: item.file,
          title: item.title.trim() || cleanDefaultTrackTitle(item.file.name),
          durationSeconds: item.duration,
        });
        successCount += 1;
        setUploadQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: "done" } : q))
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "上传失败";
        setUploadQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: "error", error: msg } : q))
        );
      }
    }

    setUploadingBatch(false);
    if (successCount > 0) {
      await reloadLibrary();
      notify("ok", `成功上传 ${successCount} 盘新磁带，所有房间立即生效！`);
      setUploadQueue((prev) => prev.filter((q) => q.status !== "done"));
    }
  };

  const handleSaveRename = async (trackId: number) => {
    if (!editingTitle.trim()) return;
    try {
      await adminUpdateTrack({ id: trackId, title: editingTitle.trim() });
      setEditingTrackId(null);
      await reloadLibrary();
      notify("ok", "音频名称已更新");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "更新失败");
    }
  };

  const handleMoveTrackPack = async (trackId: number, targetPackId: number) => {
    try {
      await adminUpdateTrack({ id: trackId, pack_id: targetPackId });
      await reloadLibrary();
      notify("ok", "已移动到目标曲包");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "移动失败");
    }
  };

  const handleDeleteTrack = async (track: TrackWithUrl) => {
    if (!window.confirm(`确定删除音频「${track.title}」吗？`)) return;
    try {
      audioPreview.stop();
      await adminDeleteTrack(track.id);
      await reloadLibrary();
      notify("ok", `已删除「${track.title}」`);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "删除失败");
    }
  };

  const selectedPack = packs.find((p) => p.id === selectedPackId) ?? null;
  const packTracks = tracks.filter((t) => t.pack_id === selectedPackId);

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#E85D2A]" />
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4">
        <form onSubmit={handleLogin} className="console-card w-full rounded-3xl p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#2A221B] bg-[#2A8C82] text-white">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-black text-[#221C17]">曲库管理后台</h1>
                <p className="text-xs text-[#685B4E]">《磁带暗号》管理员口令验证</p>
              </div>
            </div>
            <Link
              href="/"
              className="rounded-lg border-2 border-[#2A221B] bg-[#FAF5EB] p-2 text-[#221C17]"
              title="返回首页"
            >
              <Home className="h-4 w-4" />
            </Link>
          </div>

          <label className="mt-5 block text-xs font-bold text-[#685B4E]">
            请输入管理员口令（对应 Supabase{" "}
            <code className="rounded bg-[#EFE6D5] px-1 py-0.5 font-mono text-[11px] text-[#221C17]">
              ADMIN_PASSCODE
            </code>{" "}
            密钥）
          </label>
          <input
            type="password"
            autoFocus
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder="输入管理员口令..."
            className="mt-1.5 w-full rounded-xl border-2 border-[#2A221B] bg-[#FAF5EB] px-3.5 py-2.5 text-sm font-bold text-[#221C17] focus:bg-white focus:outline-none"
          />

          {authError && (
            <p className="mt-2 rounded-lg border border-[#E85D2A]/40 bg-[#FDF0EA] px-3 py-2 text-xs font-bold text-[#9E3512]">
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={loggingIn || !passcode}
            className="console-btn mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E85D2A] py-3 text-sm font-black text-white"
          >
            {loggingIn && <Loader2 className="h-4 w-4 animate-spin" />}
            解锁曲库管理
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 py-6 sm:px-6">
      {/* Header */}
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            className="console-btn flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFFDF8] text-[#221C17]"
            title="返回游戏首页"
          >
            <Home className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-black text-[#221C17]">《磁带暗号》曲库管理台</h1>
            <p className="text-xs text-[#685B4E]">
              共 {packs.length} 个曲包 · {tracks.length} 盘磁带 · 上传后全站房间立即生效
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="console-btn inline-flex items-center gap-1.5 rounded-xl bg-[#FFFDF8] px-3.5 py-2 text-xs font-bold text-[#221C17]"
        >
          <LogOut className="h-4 w-4 text-[#E85D2A]" />
          退出管理
        </button>
      </header>

      {toast && (
        <div
          className={`mb-4 rounded-xl border-2 border-[#2A221B] px-4 py-2.5 text-sm font-bold ${
            toast.kind === "ok"
              ? "bg-[#EDF7F6] text-[#1D6B63]"
              : "bg-[#FDF0EA] text-[#9E3512]"
          }`}
        >
          {toast.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Pack List & Create Pack */}
        <div className="space-y-4 lg:col-span-4">
          <div className="console-card rounded-2xl p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-black text-[#221C17]">
              <Disc3 className="h-4 w-4 text-[#E85D2A]" />
              全部曲包
            </h2>

            <div className="space-y-2">
              {packs.map((pack) => {
                const count = tracks.filter((t) => t.pack_id === pack.id).length;
                const active = pack.id === selectedPackId;
                return (
                  <div
                    key={pack.id}
                    onClick={() => setSelectedPackId(pack.id)}
                    className={`cursor-pointer rounded-xl border-2 border-[#2A221B] p-3 transition ${
                      active
                        ? "bg-[#221C17] text-white shadow-[3px_3px_0px_#E85D2A]"
                        : "bg-[#FAF5EB] text-[#221C17] hover:bg-[#EFE6D5]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/60"
                          style={{ backgroundColor: pack.accent_color }}
                        />
                        <span className="truncate text-sm font-black">{pack.name}</span>
                      </div>
                      <span className="shrink-0 rounded bg-black/15 px-1.5 py-0.5 font-mono text-xs font-bold">
                        {count} 首
                      </span>
                    </div>

                    {pack.description && (
                      <p
                        className={`mt-1 text-[11px] ${
                          active ? "text-[#D9CEBF]" : "text-[#685B4E]"
                        }`}
                      >
                        {pack.description}
                      </p>
                    )}

                    <div
                      className="mt-2.5 flex items-center gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {pack.is_default ? (
                        <span className="inline-flex items-center gap-1 rounded bg-[#D99B26] px-2 py-0.5 text-[10px] font-black text-[#221C17]">
                          <Star className="h-3 w-3 fill-current" />
                          默认曲包
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSetDefaultPack(pack)}
                          className="rounded border border-current/30 px-2 py-0.5 text-[10px] font-bold opacity-80 hover:opacity-100"
                        >
                          设为默认
                        </button>
                      )}

                      {packs.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeletePack(pack)}
                          className="ml-auto inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold text-[#E85D2A] hover:bg-black/10"
                        >
                          <Trash2 className="h-3 w-3" />
                          删除
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Create New Pack */}
          <form onSubmit={handleCreatePack} className="console-deck rounded-2xl p-4 space-y-3">
            <h3 className="flex items-center gap-1.5 text-sm font-black text-[#221C17]">
              <FolderPlus className="h-4 w-4 text-[#2A8C82]" />
              新建主题曲包
            </h3>

            <input
              type="text"
              value={newPackName}
              onChange={(e) => setNewPackName(e.target.value)}
              placeholder="曲包名称，例如：生活奇趣音效"
              maxLength={32}
              className="w-full rounded-xl border-2 border-[#2A221B] bg-[#FFFDF8] px-3 py-2 text-xs font-bold text-[#221C17] focus:outline-none"
            />
            <input
              type="text"
              value={newPackDesc}
              onChange={(e) => setNewPackDesc(e.target.value)}
              placeholder="简短介绍（可选）"
              maxLength={80}
              className="w-full rounded-xl border-2 border-[#2A221B] bg-[#FFFDF8] px-3 py-2 text-xs font-medium text-[#221C17] focus:outline-none"
            />

            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-[#685B4E]">主题色：</span>
              {PACK_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setNewPackColor(color)}
                  className={`h-6 w-6 rounded-full border-2 ${
                    newPackColor === color
                      ? "border-[#221C17] scale-110 ring-2 ring-[#221C17]/30"
                      : "border-white"
                  }`}
                  style={{ backgroundColor: color }}
                  aria-label={`选择颜色 ${color}`}
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={creatingPack || !newPackName.trim()}
              className="console-btn inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2A8C82] py-2.5 text-xs font-black text-white"
            >
              {creatingPack && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              创建新曲包
            </button>
          </form>
        </div>

        {/* Right Column: Dropzone Upload + Track List */}
        <div className="space-y-4 lg:col-span-8">
          {selectedPack ? (
            <>
              {/* Batch Dropzone */}
              <div className="console-card rounded-2xl p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-black text-[#221C17]">
                    上传音频到「{selectedPack.name}」
                  </h2>
                  <span className="text-xs font-bold text-[#685B4E]">
                    支持 m4a / mp3 / wav / ogg（单文件 ≤ 20MB）
                  </span>
                </div>

                <div
                  {...getRootProps()}
                  className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition ${
                    isDragActive
                      ? "border-[#E85D2A] bg-[#FDF0EA]"
                      : "border-[#2A221B]/40 bg-[#FAF5EB] hover:bg-[#EFE6D5]"
                  }`}
                >
                  <input {...getInputProps()} />
                  <UploadCloud className="mx-auto h-9 w-9 text-[#E85D2A]" />
                  <p className="mt-2 text-sm font-black text-[#221C17]">
                    {isDragActive
                      ? "松开鼠标，加入待上传队列！"
                      : "把音频文件拖到这里，或点击批量选择文件"}
                  </p>
                  <p className="mt-1 text-xs text-[#685B4E]">
                    对局中会自动隐藏文件名，下面显示的“展示名”仅在开奖复盘时揭晓。
                  </p>
                </div>

                {/* Upload Queue */}
                {uploadQueue.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[#221C17]">
                        待上传队列（{uploadQueue.length} 个文件）
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={uploadingBatch}
                          onClick={() => setUploadQueue([])}
                          className="rounded-lg border border-[#2A221B]/30 px-2.5 py-1 text-xs font-bold text-[#685B4E]"
                        >
                          清空
                        </button>
                        <button
                          type="button"
                          disabled={uploadingBatch}
                          onClick={handleUploadAll}
                          className="console-btn inline-flex items-center gap-1.5 rounded-lg bg-[#E85D2A] px-4 py-1 text-xs font-black text-white"
                        >
                          {uploadingBatch && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          开始批量上传
                        </button>
                      </div>
                    </div>

                    {uploadQueue.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center gap-2 rounded-xl border border-[#2A221B]/25 bg-[#FFFDF8] p-2.5"
                      >
                        <input
                          type="text"
                          value={item.title}
                          disabled={item.status === "uploading" || item.status === "done"}
                          onChange={(e) =>
                            setUploadQueue((prev) =>
                              prev.map((q) =>
                                q.id === item.id ? { ...q, title: e.target.value } : q
                              )
                            )
                          }
                          className="min-w-[160px] flex-1 rounded-lg border border-[#2A221B]/30 bg-[#FAF5EB] px-2.5 py-1 text-xs font-bold text-[#221C17]"
                          placeholder="结算揭晓展示名"
                        />
                        <span className="font-mono text-[11px] text-[#685B4E]">
                          {item.duration ? `${item.duration.toFixed(1)}s` : "--"} ·{" "}
                          {(item.file.size / 1024).toFixed(0)}KB
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                            item.status === "done"
                              ? "bg-[#EDF7F6] text-[#1D6B63]"
                              : item.status === "error"
                                ? "bg-[#FDF0EA] text-[#9E3512]"
                                : item.status === "uploading"
                                  ? "bg-[#F3E2BA] text-[#221C17]"
                                  : "bg-[#EFE6D5] text-[#685B4E]"
                          }`}
                        >
                          {item.status === "queued"
                            ? "等待上传"
                            : item.status === "uploading"
                              ? "上传中..."
                              : item.status === "done"
                                ? "已完成"
                                : item.error || "失败"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Existing Tracks Table */}
              <div className="console-card rounded-2xl p-4 sm:p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-black text-[#221C17]">
                    当前曲包磁带列表（{packTracks.length} 盘）
                  </h3>
                  {loadingLib && <Loader2 className="h-4 w-4 animate-spin text-[#E85D2A]" />}
                </div>

                {packTracks.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#2A221B]/30 bg-[#FAF5EB] py-8 text-center text-xs font-medium text-[#8A7B6A]">
                    这个曲包还没有音频，拖几个文件到上方区域即可上传！
                  </p>
                ) : (
                  <div className="space-y-2">
                    {packTracks.map((track, idx) => {
                      const previewKey = `admin-${track.id}`;
                      const isPlaying =
                        audioPreview.activeKey === previewKey && audioPreview.isPlaying;
                      const isEditing = editingTrackId === track.id;

                      return (
                        <div
                          key={track.id}
                          className="flex flex-wrap items-center gap-2.5 rounded-xl border-2 border-[#2A221B]/20 bg-[#FAF5EB] p-3"
                        >
                          <span className="font-mono text-xs font-black text-[#685B4E] w-6">
                            {String(idx + 1).padStart(2, "0")}
                          </span>

                          <button
                            type="button"
                            onClick={() => audioPreview.togglePlay(previewKey, track.publicUrl)}
                            className="console-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E85D2A] text-white"
                            aria-label={`试听 ${track.title}`}
                          >
                            {isPlaying ? (
                              <Pause className="h-3.5 w-3.5" />
                            ) : (
                              <Play className="h-3.5 w-3.5 translate-x-0.5" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            {isEditing ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={editingTitle}
                                  onChange={(e) => setEditingTitle(e.target.value)}
                                  className="w-full rounded-lg border-2 border-[#2A221B] bg-white px-2.5 py-1 text-xs font-bold"
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveRename(track.id)}
                                  className="rounded-lg bg-[#2A8C82] p-1.5 text-white"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <p className="truncate text-sm font-black text-[#221C17]">
                                  {track.title}
                                </p>
                                <p className="truncate font-mono text-[11px] text-[#8A7B6A]">
                                  {track.duration_seconds ? `${track.duration_seconds}s` : "--"} ·{" "}
                                  {(track.file_size_bytes / 1024).toFixed(0)}KB ·{" "}
                                  {track.original_filename}
                                </p>
                              </>
                            )}
                          </div>

                          {/* Pack move selector */}
                          {packs.length > 1 && (
                            <select
                              value={track.pack_id}
                              onChange={(e) =>
                                handleMoveTrackPack(track.id, Number(e.target.value))
                              }
                              className="rounded-lg border border-[#2A221B]/30 bg-white px-2 py-1 text-[11px] font-bold text-[#221C17]"
                              title="移动到其他曲包"
                            >
                              {packs.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                          )}

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTrackId(track.id);
                                setEditingTitle(track.title);
                              }}
                              className="rounded-lg border border-[#2A221B]/25 bg-white p-1.5 text-[#221C17] hover:bg-[#EFE6D5]"
                              title="重命名"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTrack(track)}
                              className="rounded-lg border border-[#E85D2A]/30 bg-white p-1.5 text-[#E85D2A] hover:bg-[#FDF0EA]"
                              title="删除音频"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="console-card rounded-2xl p-8 text-center text-sm font-bold text-[#685B4E]">
              请先在左侧创建或选择一个曲包。
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
