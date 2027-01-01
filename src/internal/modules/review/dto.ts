import type { ToolSpec } from '../llm/model.ts';
import type { ReviewProblem, ReviewResult } from './model.ts';

const MAX_PROBLEMS = 4;

export const SUBMIT_REVIEW_TOOL: ToolSpec = {
  name: 'submit_review',
  description: 'Submit the visual review: up to four problems with concrete fixes, or an empty list when the scene is good.',
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: ['problems'],
    properties: {
      problems: {
        type: 'array',
        maxItems: MAX_PROBLEMS,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['severity', 'where', 'what', 'fix'],
          properties: {
            severity: {
              type: 'string',
              enum: ['must', 'should'],
              description: 'must: the scene is broken or cannot be understood and has to be drawn again; should: polish'
            },
            where: { type: 'string', description: 'Where in the frame the issue is visible' },
            what: { type: 'string', description: 'What is visually wrong' },
            fix: { type: 'string', description: 'Concrete code-level fix instruction' }
          }
        }
      }
    }
  }
};

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function parseProblem(item: unknown): ReviewProblem | null {
  if (!item || typeof item !== 'object') return null;
  const record = item as Record<string, unknown>;
  const where = clean(record.where);
  const what = clean(record.what);
  const fix = clean(record.fix);
  if (!what && !fix) return null;
  const detail = [what, fix].filter(Boolean).join(' — ');
  // A missing severity counts as a must: better one repair too many than a broken scene passed.
  return { must: clean(record.severity).toLowerCase() !== 'should', text: where ? `${where}: ${detail}` : detail };
}

/** Normalise the submit_review tool payload; returns null when the shape is malformed. */
export function normaliseReview(input: Record<string, unknown>): ReviewResult | null {
  if (!Array.isArray(input.problems)) return null;
  const problems = input.problems
    .map(parseProblem)
    .filter((item): item is ReviewProblem => item !== null)
    .sort((a, b) => Number(b.must) - Number(a.must))
    .slice(0, MAX_PROBLEMS);
  return { status: problems.some((problem) => problem.must) ? 'problems' : 'ok', problems };
}
