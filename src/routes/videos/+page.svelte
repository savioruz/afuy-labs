<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import Tag from '#lib/components/Tag.svelte';
  import { fmtDate, money, truncate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';
  import type { MessageKey } from '#lib/i18n/index.ts';

  let { data } = $props();
  const t = useT();

  const tabs: [string, MessageKey][] = [
    ['all', 'videos.tab.all'],
    ['queued', 'status.queued'],
    ['running', 'status.running'],
    ['awaiting_review', 'videos.tab.awaiting'],
    ['ready_for_review', 'status.ready_for_review'],
    ['approved', 'status.approved'],
    ['failed', 'status.failed']
  ];
</script>

<svelte:head><title>{t('videos.pageTitle')}</title></svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>{t('videos.title')}</h1>
    <p class="sub">{t('videos.sub')}</p>
  </div>
  <div class="page-actions"><a class="btn" href="/create/topic"><Icon name="add" /> {t('dashboard.newShort')}</a></div>
</div>

<div class="tabs">
  {#each tabs as [key, labelKey]}
    <a class="tab" class:active={data.status === key} href="/videos{key === 'all' ? '' : `?status=${key}`}">
      {t(labelKey)}{#if data.counts[key] ?? (key === 'all' ? data.total : 0)}<span class="mute"> ({key === 'all' ? data.total : data.counts[key]})</span>{/if}
    </a>
  {/each}
</div>

<form method="GET" class="card" style="margin-bottom:16px">
  <div class="field-row">
    <input type="hidden" name="status" value={data.status} />
    <div class="field" style="flex:1 1 260px">
      <label for="q">{t('videos.searchLabel')}</label>
      <input id="q" name="q" type="search" value={data.q} placeholder={t('videos.searchPlaceholder')} />
    </div>
    <button class="btn ghost">{t('common.search')}</button>
    {#if data.q}<a class="mute small" href="/videos?status={data.status}">{t('common.reset')}</a>{/if}
  </div>
</form>

{#if data.videos.length === 0}
  <div class="empty">
    <h3>{data.total === 0 ? t('videos.emptyTitle') : t('videos.emptyFilteredTitle')}</h3>
    <p>{data.total === 0 ? t('videos.emptyBody') : t('videos.emptyFilteredBody')}</p>
    {#if data.total === 0}<a class="btn" href="/create/topic">{t('videos.first')}</a>{/if}
  </div>
{:else}
  <div class="table-wrap">
    <table class="data">
      <thead><tr><th>{t('table.video')}</th><th>{t('table.status')}</th><th>{t('table.style')}</th><th>{t('table.format')}</th><th>{t('table.cost')}</th><th>{t('table.created')}</th></tr></thead>
      <tbody>
        {#each data.videos as video}
          <tr>
            <td>
              <div class="row" style="gap:10px;flex-wrap:nowrap">
                {#if video.poster_path}
                  <img class="thumb portrait" src="/files/{video.poster_path}" alt="" loading="lazy" />
                {:else}
                  <span class="thumb portrait" aria-hidden="true" style="display:grid;place-items:center;color:#8d8d8d"><Icon name="video" /></span>
                {/if}
                <span style="min-width:0">
                  <a href="/videos/{video.id}">{truncate(video.title, 64)}</a>
                  <div class="mute small">{truncate(video.brief, 80)}</div>
                </span>
              </div>
            </td>
            <td><Tag status={video.status} /></td>
            <td class="mute">{video.style_name}<div class="mono small">v{video.style_version_no}</div></td>
            <td class="mute nowrap">{video.width}×{video.height}<div class="small">{video.fps} fps · {video.settings.duration_s ?? '—'} s</div></td>
            <td class="nowrap">{money(video.cost_estimate)}</td>
            <td class="mute nowrap">{fmtDate(video.created_at, data.locale)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}
