import type { ImageRequest, ImageRoutes } from '../images/model.ts';
import type { CharacterExpression, CharacterVersion } from '../characters/model.ts';
import type { LlmEndpoint, TokenUsage, ToolSpec } from '../llm/model.ts';
import type { ChannelBrief } from '../niches/model.ts';
import type { FrameSize } from '../render/model.ts';
import type { WebProvider } from '../research/model.ts';
import type { NarrationLine } from '../timeline/model.ts';
import type { Source } from '../videos/model.ts';

export const MEDIUMS = ['photo', 'cartoon', 'world'] as const;
export type Medium = (typeof MEDIUMS)[number];

export const TRANSITIONS = ['cut', 'dissolve', 'push', 'wipe', 'slide', 'zoom', 'iris'] as const;
export type Transition = (typeof TRANSITIONS)[number];

export const CHARACTER_POSES = ['standing', 'sitting', 'riding'] as const;
export type CharacterPose = (typeof CHARACTER_POSES)[number];

/** One scene of the plan; it is also the whole assignment of one subagent. */
export interface PlannedScene {
  id: string;
  /** Narration line ids spoken during this scene, in order. */
  lines: string[];
  /** What the viewer understands after this scene. */
  beat: string;
  /** The single dominant picture. */
  picture: string;
  /** What moves, and which words trigger it. */
  motion: string;
  /** Short texts drawn by the scene. */
  onScreen: string[];
  /** Keys of the photos it must show. */
  images: string[];
  /** How this scene comes in; defaults to the film's transition. */
  transition?: Transition;
  characterExpression?: CharacterExpression | 'none';
  characterPose?: CharacterPose;
}

export interface FilmPlan {
  /** Art direction shared by all scenes. */
  look: string;
  /** Visual medium; missing in an old plan means 'photo'. */
  medium?: Medium;
  transition: Transition;
  narration: NarrationLine[];
  images: ImageRequest[];
  scenes: PlannedScene[];
  sources: Source[];
}

/** Parts the planner wants redrawn although their plan entry may be unchanged. */
export interface Redraw {
  art: boolean;
  scenes: string[];
}

/** Progress of the subagents, stored after every finished file so a retry resumes there. */
export interface AuthorState {
  /** Reviewer's note the plan does not reflect yet. */
  pending: string | null;
  art: boolean;
  scenes: string[];
}

export interface Problem {
  /** Has to be fixed: the film cannot be rendered like this, or the reviewer rejected it. Others only make it worse. */
  fatal: boolean;
  text: string;
}

export interface ToolOutcome {
  content: string;
  /** The agent's job is done; the loop stops after this call. */
  finished?: boolean;
}

export interface AgentTool extends ToolSpec {
  /** Calls without side effects run in parallel when the model sends several at once. */
  readOnly: boolean;
  run(input: Record<string, unknown>): Promise<ToolOutcome>;
}

export interface MusicScene {
  id: string;
  /** Length in beats (or even units when there is no tempo sync). */
  beats: number;
  beat: string;
  picture: string;
  motion: string;
  onScreen: string[];
  images: string[];
  /** How this scene comes in; defaults to the film's transition. */
  transition?: Transition;
  characterExpression?: CharacterExpression | 'none';
  characterPose?: CharacterPose;
}

export interface MusicPlan {
  look: string;
  /** Visual medium; missing in an old plan means 'photo'. */
  medium?: Medium;
  transition: Transition;
  /** Mood direction: manual choice or derived from researching the song. */
  mood: string;
  images: ImageRequest[];
  scenes: MusicScene[];
  sources: Source[];
}

export interface MusicSong {
  song: string;
  artist: string;
  bpm: number | null;
  /** Cut scenes on the tempo grid (needs bpm). */
  sync: boolean;
  /** Manual mood from the user, or null to let the planner research the song. */
  mood: string | null;
  topic: string | null;
  sourceLink: string | null;
  /** Beats (or even units) the scene lengths must sum to, and the seconds per unit. */
  units: number;
  unitS: number;
}

export interface MusicAuthorInput extends AuthorInput {
  song: MusicSong;
}

export interface AuthorInput {
  projectDir: string;
  title: string;
  brief: string;
  language: string;
  durationS: number;
  size: FrameSize;
  style: { name: string; content: string };
  /** Immutable character version and workspace-relative asset paths. */
  character?: CharacterVersion | null;
  /** The channel the film is published on, when the video belongs to one. */
  channel: ChannelBrief | null;
  /** Photos the user gave with the video, in order (keys user1, user2, …). Files live outside the project. */
  photos: { file: string; caption: string }[];
  /** 'user': only the user's photos; 'web': they come first and the planner may add more. */
  photoSource: 'user' | 'web';
  /** Show the channel logo and @handle in a top corner for the whole film. */
  watermark: boolean;
  captions: boolean;
  /** How many scene subagents write at the same time. */
  subagents: number;
  agent: LlmEndpoint;
  web: { search: WebProvider | null; fetch: WebProvider | null };
  images: ImageRoutes;
  log: (line: string) => void;
  shouldAbort: () => boolean;
  /** Called after every model reply, so a failed run is still accounted for. */
  onUsage: (usage: TokenUsage) => void;
}
