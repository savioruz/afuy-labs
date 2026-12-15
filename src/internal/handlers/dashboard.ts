import { listSummaries } from '../modules/jobs/repository.ts';
import { providerFor } from '../modules/providers/service.ts';
import { preflight } from '../modules/toolchain/service.ts';
import { countByStatus, listVideos } from '../modules/videos/repository.ts';

export const load = () => {
  const counts = countByStatus();
  return {
    check: preflight(),
    counts: {
      active: (counts.queued ?? 0) + (counts.running ?? 0),
      awaiting: counts.awaiting_review ?? 0,
      review: counts.ready_for_review ?? 0,
      approved: counts.approved ?? 0
    },
    videos: listVideos({ limit: 6 }),
    active: listSummaries('active', 6),
    failures: listSummaries('failed', 4),
    routes: { agent: providerFor('agent') !== null, tts: providerFor('tts') !== null }
  };
};
