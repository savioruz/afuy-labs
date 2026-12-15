import type { ServerLoad } from '@sveltejs/kit';
import { getSettings } from '../modules/settings/repository.ts';
import { countActive } from '../modules/jobs/repository.ts';
import { countByStatus } from '../modules/videos/repository.ts';

export const load = (({ locals }) => ({
  user: locals.user,
  reviewCount: countByStatus().ready_for_review ?? 0,
  runningJobs: countActive(),
  locale: getSettings().ui_language
})) satisfies ServerLoad;
