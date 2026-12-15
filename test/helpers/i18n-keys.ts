import { KIND_LABELS, PROTOCOL_LABELS } from '../../src/lib/providerCatalogue.js';
import { TOPIC_STATUSES } from '../../src/internal/modules/niches/model.ts';
import { STATUS } from '../../src/lib/format.js';

/** Keys the UI builds by concatenation, so the type checker cannot see them. */
export const KIND_LABEL_KEYS_FOR_TESTS = {
  kinds: Object.keys(KIND_LABELS),
  protocols: Object.keys(PROTOCOL_LABELS),
  statuses: Object.keys(STATUS),
  topicStatuses: TOPIC_STATUSES
};
