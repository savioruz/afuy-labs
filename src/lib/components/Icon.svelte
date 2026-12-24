<script lang="ts">
  import { ICONS } from '#lib/icons.js';

  let { name, size = 16, label = '' } = $props();
  const Glyph = $derived(ICONS[name]);
</script>

{#if Glyph}
  <span
    class="icon"
    style="--icon-size:{size}px"
    aria-hidden={label ? undefined : 'true'}
    role={label ? 'img' : undefined}
    aria-label={label || undefined}
  >
    <Glyph {size} />
  </span>
{/if}

<style>
  .icon {
    display: inline-flex;
    flex: 0 0 auto;
    line-height: 0;
  }
  .icon :global(svg) {
    width: var(--icon-size);
    height: var(--icon-size);
    display: block;
  }
</style>
