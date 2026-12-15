import type { LibraryInfo } from '../styles/model.ts';

export interface PreflightReport {
  ok: boolean;
  checks: { id: string; label: string; ok: boolean; detail: string }[];
  library: LibraryInfo;
  checkedAt: string;
}

/** Version record stored with every job workspace. */
export interface ToolchainRecord {
  at: string;
  commit: string | null;
  versions: Record<string, string>;
  ok: boolean;
}
