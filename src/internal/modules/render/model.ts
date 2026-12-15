/** Hooks every long-running tool call honours. */
export interface ToolHooks {
  onLine?: (line: string) => void;
  shouldAbort?: () => boolean;
}

export interface ToolRun {
  code: number;
  out: string;
  ms: number;
  /** Mean CPU percentage, null when the process ended before the first sample. */
  cpu: number | null;
  memMb: number | null;
}

export interface FrameSize {
  width: number;
  height: number;
}
