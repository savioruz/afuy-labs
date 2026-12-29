import type { ToolSpec } from '../llm/model.ts';
import type { ReviewResult } from './model.ts';

const MAX_PROBLEMS = 4;

export const SUBMIT_REVIEW_TOOL: ToolSpec = {
  name: 'submit_review',
  description: 'Submit the visual review verdict and up to four concrete fix instructions for the scene.',
  parameters: {
    type: 'object',
    additionalProperties: false,
    required: ['verdict', 'problems'],
    properties: {
      verdict: { type: 'string', enum: ['pass', 'fix'] },
      problems: {
        type: 'array',
        maxItems: MAX_PROBLEMS,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['where', 'what', 'fix'],
          properties: {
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

function formatProblem(item: unknown): string | null {
  if (!item || typeof item !== 'object') return null;
  const record = item as Record<string, unknown>;
  const where = clean(record.where);
  const what = clean(record.what);
  const fix = clean(record.fix);
  if (!what && !fix) return null;
  const detail = [what, fix].filter(Boolean).join(' — ');
  return where ? `${where}: ${detail}` : detail;
}

/** Normalise the submit_review tool payload; returns null when the shape is malformed. */
export function normaliseReview(input: Record<string, unknown>): ReviewResult | null {
  const verdict = input.verdict;
  if (verdict !== 'pass' && verdict !== 'fix') return null;
  if (verdict === 'pass') return { status: 'ok', problems: [] };
  if (!Array.isArray(input.problems)) return null;
  const problems = input.problems
    .map(formatProblem)
    .filter((item): item is string => item !== null)
    .slice(0, MAX_PROBLEMS);
  if (!problems.length) return { status: 'ok', problems: [] };
  return { status: 'problems', problems };
}
