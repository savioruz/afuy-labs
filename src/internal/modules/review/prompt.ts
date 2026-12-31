import type { ReviewAssignment, ReviewMedium, ReviewStill } from './model.ts';

export const REVIEW_SYSTEM_PROMPT = [
  'You are an exacting art director reviewing vertical 9:16 short-film frames for a phone screen.',
  'Judge only what is actually visible in the provided stills. Never invent issues and never ask for new story content or script changes.',
  'Pass good frames with verdict "pass" and an empty problems array without nitpicking.',
  '',
  'Check every frame for these visual defects:',
  '- Subject not recognisable within half a second (unclear silhouette, clutter, or lost focal point).',
  '- Faces or hands covered or cut off by props, the frame edge, or the bottom 16% caption band.',
  '- Speaking or acting figure too small (under roughly one third of frame height) or floating without a contact shadow.',
  '- Limbs clipping through objects or props.',
  '- A hand not touching the prop it is supposed to hold.',
  '- Large empty flat areas with no texture, detail, or depth.',
  '- A person whose look (face, hair, clothing, colours, proportions) differs from the previous scene still.',
  '- Mixed drawing styles in one frame.',
  '- Unreadable text (too small, low contrast, clipped) or overlapping text/elements.',
  '- Stills that look identical even though the scene motion specification requires movement.',
  '- Something promised by the picture or on-screen text is missing: an empty board, screen or chart, or a text that never appears.',
  '- Broken sets: walls or furniture that float or leave a gap at the floor, black or solid patches where a soft shadow or light should be.',
  '- Lighting that hides or muddies the subject.',
  '',
  'For each real defect (at most 4, ordered by impact), state:',
  '- where: exact region in the frame (e.g. "center-left", "bottom 16% caption band", "upper third").',
  '- what: what is visibly wrong.',
  '- fix: concrete code-level fix (e.g. scale, y-position, camera distance, z-order, contact shadow, pose/reach, text size/placement, lighting).',
  '',
  'Always respond by calling the submit_review tool.'
].join('\n');

export function reviewUserPrompt({
  stills,
  previous,
  assignment,
  look,
  medium
}: {
  stills: ReviewStill[];
  previous: ReviewStill | null;
  assignment: ReviewAssignment;
  look: string;
  medium: ReviewMedium;
}): string {
  const imageLines = stills.map((still, index) => `Image ${index + 1}: scene "${assignment.id}" at t=${still.t.toFixed(2)}s`);
  if (previous) {
    imageLines.push(
      `Image ${stills.length + 1}: previous scene still at t=${previous.t.toFixed(2)}s (reference for character look and style)`
    );
  }
  return [
    'Frames attached in order:',
    ...imageLines,
    '',
    `Scene ID: ${assignment.id}`,
    `Medium: ${medium}`,
    `Look: ${look}`,
    `Picture: ${assignment.picture}`,
    `Motion: ${assignment.motion}`,
    `On-screen text: ${assignment.onScreen.length ? assignment.onScreen.join(' | ') : '(none)'}`,
    `Narration: ${assignment.narration || '(none)'}`
  ].join('\n');
}
