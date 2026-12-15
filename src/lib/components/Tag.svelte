<script lang="ts">
  import { STATUS } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';
  import type { MessageKey } from '#lib/i18n/index.ts';
  let { status, label = null }: { status: string; label?: string | null } = $props();
  const t = useT();
  const known = $derived(status in STATUS);
  const meta = $derived(known ? STATUS[status as keyof typeof STATUS] : { tone: 'gray' });
  const text = $derived(label ?? (known ? t(`status.${status}` as MessageKey) : status));
</script>

<span class="tag {meta.tone}">{text}</span>
