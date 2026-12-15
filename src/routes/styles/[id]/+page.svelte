<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import { fmtDate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';

  let { data, form } = $props();
  const t = useT();
  const style = $derived(data.style);
  const active = $derived(data.active);
</script>

<svelte:head><title>{t('styles.detailTitle', { name: style.name })}</title></svelte:head>

<div class="breadcrumb"><a href="/styles">{t('nav.styles')}</a><span class="crumb-sep">/</span><span>{style.name}</span></div>

<div class="page-head">
  <div class="titles">
    <h1>{style.name} {#if active}<span class="mute mono" style="font-size:13px">v{active.version_no}</span>{/if}</h1>
    <p class="sub">
      {style.name_cn ?? ''}{style.category ? ` · ${style.category}` : ''}{style.film ? ` · ${t('styles.filmDemo', { film: style.film })}` : ''}
    </p>
  </div>
  <div class="page-actions">
    {#if style.requires_image_gen}<span class="tag yellow">{t('styles.needsImageGen')}</span>{/if}
  </div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}

<div style="display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:16px;margin-top:16px" class="style-layout">
  <div>
    <div class="panel">
      <div class="panel-head">
        <h2>STYLE.md</h2>
        {#if active}<span class="mute small mono">{active.content_ref}</span>{/if}
      </div>
      <div class="panel-body tight">
        {#if data.content}
          <pre class="doc" style="border:0;max-height:560px">{data.content}</pre>
        {:else}
          <div class="panel-body mute">{t('styles.noContent')}</div>
        {/if}
      </div>
    </div>

    <div class="panel" style="margin-top:16px">
      <div class="panel-head"><h2>{t('styles.history')}</h2><span class="mute small">{t('common.versions', { n: data.versions.length })}</span></div>
      <div class="panel-body tight">
        <div class="table-wrap" style="border:0">
          <table class="data">
            <thead><tr><th>{t('table.version')}</th><th>{t('table.note')}</th><th>{t('table.time')}</th><th>{t('table.source')}</th><th></th></tr></thead>
            <tbody>
              {#each data.versions as version}
                <tr>
                  <td class="mono nowrap">
                    v{version.version_no}
                    {#if version.id === active?.id}<span class="tag blue" style="margin-left:6px">{t('styles.active')}</span>{/if}
                  </td>
                  <td>{version.change_note || '—'}</td>
                  <td class="mute nowrap">{fmtDate(version.created_at, data.locale)}</td>
                  <td class="mute nowrap">{version.source_version_no ? t('styles.fromVersion', { version: version.source_version_no }) : '—'}</td>
                  <td class="actions">
                    <div class="btn-row" style="justify-content:flex-end">
                      {#if version.id !== active?.id}
                        <form method="POST" action="?/activate">
                          <input type="hidden" name="versionId" value={version.id} />
                          <button class="btn ghost xs">{t('styles.activate')}</button>
                        </form>
                        <form method="POST" action="?/rollback">
                          <input type="hidden" name="versionId" value={version.id} />
                          <button class="btn ghost xs">{t('styles.rollback')}</button>
                        </form>
                      {/if}
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="panel" style="margin-top:16px">
      <div class="panel-head"><h2>{t('styles.compare')}</h2></div>
      <div class="panel-body">
        <form method="GET" class="field-row">
          <div class="field">
            <label for="a">{t('styles.from')}</label>
            <select id="a" name="a">
              {#each data.versions as version}<option value={version.id} selected={version.id === data.aId}>v{version.version_no} · {version.change_note || '—'}</option>{/each}
            </select>
          </div>
          <div class="field">
            <label for="b">{t('styles.to')}</label>
            <select id="b" name="b">
              {#each data.versions as version}<option value={version.id} selected={version.id === data.bId}>v{version.version_no} · {version.change_note || '—'}</option>{/each}
            </select>
          </div>
          <button class="btn ghost">{t('styles.diff')}</button>
        </form>
        {#if data.diff}
          <div class="diff" style="margin-top:12px">
            {#each data.diff as row}
              <div class="diff-row {row.type}">
                <span class="n">{row.aNo ?? ''}</span>
                <span class="n">{row.bNo ?? ''}</span>
                <span class="text">{row.text}</span>
              </div>
            {/each}
          </div>
        {:else}
          <p class="mute small" style="margin:12px 0 0">{t('styles.diffHint')}</p>
        {/if}
      </div>
    </div>

    <div class="panel" style="margin-top:16px">
      <div class="panel-head"><h2>{t('styles.saveNew')}</h2><span class="mute small">{t('styles.saveNewHint')}</span></div>
      <div class="panel-body">
        <form method="POST" action="?/save">
          <div class="field">
            <label for="content">{t('styles.contentLabel')}</label>
            <textarea id="content" name="content" class="code" style="min-height:280px" spellcheck="false">{data.content}</textarea>
          </div>
          <div class="field" style="margin-top:12px">
            <label for="note">{t('styles.noteLabel')}</label>
            <input id="note" name="note" type="text" placeholder={t('styles.notePlaceholder')} required />
          </div>
          <p style="margin-top:12px"><button class="btn"><Icon name="edit" /> {t('styles.saveVersion')}</button></p>
        </form>
      </div>
    </div>
  </div>

  <aside>
    {#if data.hasPoster}
      <img class="poster" src="/styles/{style.id}/poster" alt={t('styles.posterAlt', { name: style.name })} style="max-width:100%;margin-bottom:12px" />
    {/if}
    <div class="card">
      <table class="kv">
      <tbody>
        <tr><th>{t('styles.meta.slug')}</th><td class="mono">{style.slug}</td></tr>
        <tr><th>{t('styles.meta.category')}</th><td>{style.category ?? '—'}</td></tr>
        <tr><th>{t('styles.meta.bestFor')}</th><td>{style.uses.join(', ') || '—'}</td></tr>
        <tr><th>{t('styles.meta.license')}</th><td>{style.license ?? '—'}</td></tr>
        <tr><th>{t('styles.meta.attribution')}</th><td>{style.attribution ?? '—'}</td></tr>
        <tr><th>{t('styles.meta.source')}</th><td>{#if style.source_url}<a href={style.source_url} rel="noreferrer" target="_blank">{t('styles.meta.library')}</a>{:else}—{/if}</td></tr>
        <tr><th>{t('styles.meta.synced')}</th><td>{fmtDate(style.synced_at, data.locale)}</td></tr>
      </tbody>
      </table>
    </div>
    <p class="mute small" style="margin-top:12px">{t('styles.footnote')}</p>
  </aside>
</div>

<style>
  @media (max-width: 900px) { .style-layout { grid-template-columns: 1fr !important; } }
</style>
