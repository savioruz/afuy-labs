<script lang="ts">
  import { Tag } from 'carbon-components-svelte';
  import { STATUS } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';
  import type { MessageKey } from '#lib/i18n/index.ts';
  let { status, label = null }: { status: string; label?: string | null } = $props();
  const t = useT();
  const known = $derived(status in STATUS);
  const type = $derived(
    (known ? STATUS[status as keyof typeof STATUS].tone : 'gray') as 'gray' | 'blue' | 'purple' | 'teal' | 'magenta' | 'green' | 'red'
  );
  const text = $derived(label ?? (known ? t(`status.${status}` as MessageKey) : status));
</script>

<Tag {type} size="sm">{text}</Tag>
