import type { ServerLoad } from '@sveltejs/kit';
import { countActive } from '../modules/jobs/repository.ts';
import { countByStatus } from '../modules/videos/repository.ts';

export const load = (({ locals }) => ({
  user: locals.user,
  reviewCount: countByStatus().ready_for_review ?? 0,
  runningJobs: countActive()
})) satisfies ServerLoad;
