declare module "recorder-core" {
  interface RecorderInstance {
    open(success: () => void, fail: (msg: string, isUserNotAllow: boolean) => void): void;
    start(): void;
    stop(
      success: (blob: Blob, duration: number) => void,
      fail: (msg: string) => void
    ): void;
    close(success?: () => void): void;
  }

  interface RecorderOptions {
    type: "mp3" | "wav";
    sampleRate: number;
    bitRate: number;
    onProcess?: (
      buffers: Int16Array[],
      powerLevel: number,
      duration: number,
      sampleRate: number
    ) => void;
  }

  interface RecorderStatic {
    (options: RecorderOptions): RecorderInstance;
    CLog?: (...args: unknown[]) => void;
  }

  const Recorder: RecorderStatic;
  export default Recorder;
}

declare module "recorder-core/src/engine/mp3" {}
declare module "recorder-core/src/engine/mp3-engine" {}
declare module "recorder-core/src/engine/wav" {}
