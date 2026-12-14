export interface RecordedVoiceResult {
  blob: Blob;
  durationSeconds: number;
  ext: "mp3" | "wav";
  mimeType: "audio/mpeg" | "audio/wav";
}

type RecorderStatic = (options: {
  type: "mp3" | "wav";
  sampleRate: number;
  bitRate: number;
  onProcess?: (
    buffers: Int16Array[],
    powerLevel: number,
    duration: number,
    sampleRate: number
  ) => void;
}) => {
  open(success: () => void, fail: (msg: string, isUserNotAllow: boolean) => void): void;
  start(): void;
  stop(success: (blob: Blob, duration: number) => void, fail: (msg: string) => void): void;
  close(success?: () => void): void;
};

let cachedRecorderCtor: RecorderStatic | null = null;

async function loadRecorderCore(): Promise<RecorderStatic> {
  if (cachedRecorderCtor) return cachedRecorderCtor;
  // IMPORTANT: recorder-core MUST be imported strictly before engine plugins
  const mod = await import("recorder-core");
  await import("recorder-core/src/engine/mp3");
  await import("recorder-core/src/engine/mp3-engine");
  await import("recorder-core/src/engine/wav");

  const Recorder = (mod.default ?? mod) as unknown as RecorderStatic & {
    TrafficImgUrl?: string;
  };
  // Disable third-party 51.la analytics beacon bundled in recorder-core
  Recorder.TrafficImgUrl = "";
  cachedRecorderCtor = Recorder;
  return Recorder;
}

/**
 * Cross-platform browser voice recorder powered by `recorder-core`.
 * Records 16kHz mono 64kbps MP3 so Android Chrome, iOS Safari, WeChat browser,
 * and Desktop browsers all play each other's recordings with 100% compatibility.
 */
export class VoiceClipRecorder {
  private instance: ReturnType<RecorderStatic> | null = null;
  private isRecording = false;
  private currentFormat: "mp3" | "wav" = "mp3";

  async start(callbacks?: {
    onProcess?: (powerLevel: number, durationMs: number) => void;
  }): Promise<void> {
    if (this.isRecording) return;

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      throw new Error("当前浏览器或非 HTTPS 环境不支持录音，请切到外部语音模式或使用 Safari/Chrome。");
    }

    const Recorder = await loadRecorderCore();

    const tryOpen = (format: "mp3" | "wav") =>
      new Promise<void>((resolve, reject) => {
        const rec = Recorder({
          type: format,
          sampleRate: 16000,
          bitRate: format === "mp3" ? 64 : 16,
          onProcess: (_buffers, powerLevel, duration) => {
            callbacks?.onProcess?.(powerLevel, duration);
          },
        });

        rec.open(
          () => {
            this.instance = rec;
            this.currentFormat = format;
            this.isRecording = true;
            rec.start();
            resolve();
          },
          (msg, isUserNotAllow) => {
            try {
              rec.close();
            } catch {
              // ignore
            }
            if (isUserNotAllow) {
              reject(new Error("未授予麦克风权限：请在浏览器地址栏或手机设置中允许麦克风后再点录制。"));
            } else {
              reject(new Error(`无法启动麦克风：${msg || "请检查录音设备"}`));
            }
          }
        );
      });

    try {
      await tryOpen("mp3");
    } catch (err) {
      // If user denied mic, don't retry with wav
      const message = err instanceof Error ? err.message : "";
      if (message.includes("未授予麦克风权限")) {
        throw err;
      }
      await tryOpen("wav");
    }
  }

  async stop(): Promise<RecordedVoiceResult> {
    const rec = this.instance;
    if (!rec || !this.isRecording) {
      throw new Error("当前没有正在进行的录音");
    }

    const format = this.currentFormat;
    this.isRecording = false;

    return new Promise<RecordedVoiceResult>((resolve, reject) => {
      rec.stop(
        (blob, durationMs) => {
          try {
            rec.close();
          } catch {
            // ignore
          }
          this.instance = null;
          const ext = format === "mp3" ? "mp3" : "wav";
          const mimeType = format === "mp3" ? "audio/mpeg" : "audio/wav";
          resolve({
            blob,
            durationSeconds: Math.max(0.5, Math.round((durationMs / 1000) * 10) / 10),
            ext,
            mimeType,
          });
        },
        (msg) => {
          try {
            rec.close();
          } catch {
            // ignore
          }
          this.instance = null;
          reject(new Error(`生成传音音频失败：${msg || "请重试"}`));
        }
      );
    });
  }

  cancel(): void {
    this.isRecording = false;
    if (this.instance) {
      try {
        this.instance.close();
      } catch {
        // ignore
      }
      this.instance = null;
    }
  }
}
