export interface NarrationLine {
  id: string;
  text: string;
}

export interface TimedLine extends NarrationLine {
  start: number;
  end: number;
  /** Silences inside the line, as [from, to] in film seconds. */
  pauses: [number, number][];
}

export interface Timeline {
  duration: number;
  lines: TimedLine[];
}

/** A figure the narrator speaks. */
export interface Fact {
  value: string;
  unit: string;
}

export interface TimedFact extends Fact {
  line: string;
  /** When the narrator reaches the figure. */
  at: number;
  start: number;
  end: number;
}
