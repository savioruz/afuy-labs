/** A deterministic music brief: the style sets the palette, the film sets the pace. */
export function musicPrompt({ styleName, category, seconds }: { styleName: string; category: string | null; seconds: number }): string {
  return [
    `Instrumental background score for a ${Math.round(seconds)} second vertical short film.`,
    `Style reference: ${styleName}${category ? ` (${category})` : ''}.`,
    'Mood: measured, curious, cinematic, never busy.',
    'No vocals, no lyrics, no spoken word.',
    'Leave room for narration: low-mid register, soft attacks, gentle dynamics, no heavy drums under speech.',
    'Start quietly and end with a short natural decay so the film can fade out.'
  ].join(' ');
}
