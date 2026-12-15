import type { ToolHooks } from '../render/model.ts';
import type { Timeline } from '../timeline/model.ts';

/** A routed speech or music provider with its decrypted key. */
export interface AudioProvider {
  protocol: string;
  base_url: string;
  model: string;
  voice: string | null;
  secret: string;
}

export interface Voice {
  id: string;
  label: string;
}

/** One cached TTS clip in voice/manifest.json. */
export interface CachedClip {
  hash: string;
  file: string;
  pauses?: [number, number][];
}

export interface VoiceInput extends Pick<ToolHooks, 'shouldAbort'> {
  projectDir: string;
  provider: AudioProvider;
  voice: string | null;
  /** Requested length; it only widens the pauses, the audio decides the real one. */
  hintSeconds: number;
  /** Seconds after the last word: room for the score, or for the channel end card. */
  tailSeconds: number;
  /** Absolute path of the score, or null for narration only. */
  music: string | null;
  musicVolumeDb: number;
  log: (line: string) => void;
}

export interface VoiceResult {
  timeline: Timeline;
  mixPath: string;
  /** Characters sent to the TTS provider in this run; cached lines cost nothing. */
  synthChars: number;
}
