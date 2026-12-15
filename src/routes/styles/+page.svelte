<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import { truncate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';

  let { data, form } = $props();
  const t = useT();
</script>

<svelte:head><title>{t('styles.pageTitle')}</title></svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>{t('styles.title')}</h1>
    <p class="sub">
      {t('styles.sub')}
      {data.library.exists ? t('styles.sourceLibrary', { commit: data.library.commit ?? '?' }) : t('styles.sourceMissing')}
    </p>
  </div>
  <div class="page-actions">
    <form method="POST" action="?/sync">
      <button class="btn secondary"><Icon name="renew" /> {t('styles.sync')}</button>
    </form>
  </div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}

<form method="GET" class="card" style="margin:16px 0">
  <div class="field-row">
    <div class="field" style="flex:2 1 260px">
      <label for="q">{t('styles.search')}</label>
      <input id="q" name="q" type="search" placeholder={t('styles.searchPlaceholder')} value={data.q} />
    </div>
    <div class="field" style="flex:1 1 200px">
      <label for="category">{t('styles.category')}</label>
      <select id="category" name="category">
        <option value="">{t('styles.allCategories')}</option>
        {#each data.categories as category}
          <option value={category} selected={category === data.category}>{category}</option>
        {/each}
      </select>
    </div>
    <button class="btn ghost">{t('styles.apply')}</button>
    {#if data.q || data.category}<a class="mute small" href="/styles">{t('common.reset')}</a>{/if}
  </div>
</form>

{#if data.styles.length === 0}
  <div class="empty">
    <h3>{data.total === 0 ? t('styles.emptyTitle') : t('styles.emptyFilteredTitle')}</h3>
    <p>{data.total === 0 ? t('styles.emptyBody') : t('styles.emptyFilteredBody')}</p>
    {#if data.total === 0}<form method="POST" action="?/sync"><button class="btn">{t('styles.sync')}</button></form>{/if}
  </div>
{:else}
  <div class="table-wrap">
    <table class="data">
      <thead>
        <tr><th>{t('table.style')}</th><th>{t('table.category')}</th><th>{t('table.bestFor')}</th><th>{t('table.version')}</th><th></th></tr>
      </thead>
      <tbody>
        {#each data.styles as style}
          <tr>
            <td>
              <a href="/styles/{style.id}">{style.name}</a>
              {#if style.requires_image_gen}<span class="tag yellow" title={t('styles.imageGenTitle')}>{t('styles.imageGenTag')}</span>{/if}
              <div class="mute small">
                {style.name_cn ?? style.slug}{style.film ? ` · ${t('styles.filmDemo', { film: style.film })}` : ''}
              </div>
            </td>
            <td class="mute">{style.category ?? '—'}</td>
            <td class="mute small" style="max-width:280px">{style.uses.length ? style.uses.join(' · ') : '—'}</td>
            <td class="nowrap">
              {#if style.active_version_no}
                <span class="mono">v{style.active_version_no}</span>
                <span class="mute small">{t('common.versionOf', { n: style.version_count })}</span>
              {:else}
                <span class="tag gray">{t('styles.noVersion')}</span>
              {/if}
            </td>
            <td class="actions"><a class="btn ghost sm" href="/styles/{style.id}">{t('styles.open')}</a></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p class="mute small" style="margin-top:8px">
    {t('styles.summary', { shown: data.styles.length, total: data.total, attribution: truncate(t('styles.attribution'), 120) })}
  </p>
{/if}
