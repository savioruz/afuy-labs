import { readFile } from 'node:fs/promises';
import { AppError, messageOf } from '../../shared/errors.ts';
import { t } from '../../shared/i18n.ts';
import type { MessageImage } from '../llm/model.ts';
import { normaliseReview, SUBMIT_REVIEW_TOOL } from './dto.ts';
import type { ReviewInput, ReviewResult } from './model.ts';
import { REVIEW_SYSTEM_PROMPT, reviewUserPrompt } from './prompt.ts';

/** Review rendered stills of one scene; returns skipped instead of throwing except on job cancellation. */
export async function reviewScene({ client, stills, previous, assignment, look, medium, log }: ReviewInput): Promise<ReviewResult> {
  if (!stills.length) {
    log(t('logs.review.skipped', { id: assignment.id, reason: 'no stills' }));
    return { status: 'skipped', problems: [] };
  }
  const cache = new Map<string, Promise<MessageImage>>();
  const loadImage = (file: string): Promise<MessageImage> => {
    let pending = cache.get(file);
    if (!pending) {
      const mediaType = file.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
      pending = readFile(file).then((buf) => ({ mediaType, base64: buf.toString('base64') }));
      cache.set(file, pending);
    }
    return pending;
  };
  try {
    const files = [...stills.map((still) => still.file), ...(previous ? [previous.file] : [])];
    const images = await Promise.all(files.map(loadImage));
    const text = reviewUserPrompt({ stills, previous, assignment, look, medium });
    const reply = await client.send(REVIEW_SYSTEM_PROMPT, [{ role: 'user', text, images }], [SUBMIT_REVIEW_TOOL]);
    const call = reply.calls.find((entry) => entry.name === SUBMIT_REVIEW_TOOL.name);
    if (!call) {
      log(t('logs.review.skipped', { id: assignment.id, reason: 'no tool call' }));
      return { status: 'skipped', problems: [] };
    }
    const result = normaliseReview(call.input);
    if (!result) {
      log(t('logs.review.skipped', { id: assignment.id, reason: 'malformed reply' }));
      return { status: 'skipped', problems: [] };
    }
    if (result.status === 'ok') log(t('logs.review.ok', { id: assignment.id }));
    else {
      log(t('logs.review.problems', { id: assignment.id, n: result.problems.length }));
      for (const problem of result.problems) log(`  · ${problem}`);
    }
    return result;
  } catch (error) {
    if (error instanceof AppError && error.key === 'errors.llm.cancelled') throw error;
    log(t('logs.review.skipped', { id: assignment.id, reason: messageOf(error) }));
    return { status: 'skipped', problems: [] };
  }
}
