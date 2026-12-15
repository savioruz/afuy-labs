<script>
  import { STATUS } from '#lib/format.js';
  let { status, label = null } = $props();
  const meta = $derived(STATUS[status] ?? { label: status, tone: 'gray' });
</script>

<span class="tag {meta.tone}">{label ?? meta.label}</span>
