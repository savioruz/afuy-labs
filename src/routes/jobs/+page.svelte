<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import Icon from '#lib/components/Icon.svelte';
  import Tag from '#lib/components/Tag.svelte';
  import { fmtDate, money, truncate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';
  import type { MessageKey } from '#lib/i18n/index.ts';

  let { data, form } = $props();
  const t = useT();

  const tabs: [string, MessageKey][] = [
    ['all', 'videos.tab.all'],
    ['queued', 'status.queued'],
    ['running', 'status.running'],
    ['awaiting_review', 'status.awaiting_review'],
    ['done', 'status.done'],
    ['failed', 'status.failed'],
    ['cancelled', 'status.cancelled']
  ];

  const active = $derived(data.jobs.some((job: { status: string }) => ['queued', 'running'].includes(job.status)));
  onMount(() => {
    const timer = setInterval(() => { if (active) invalidateAll(); }, 3000);
    return () => clearInterval(timer);
  });
</script>

<svelte:head><title>{t('jobs.pageTitle')}</title></svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>{t('jobs.title')}</h1>
    <p class="sub">{t('jobs.sub')}</p>
  </div>
  <div class="page-actions"><a class="btn ghost" href="/settings/runtime">{t('jobs.runtime')}</a></div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}

<div class="tabs">
  {#each tabs as [key, labelKey]}
    <a class="tab" class:active={data.status === key} href="/jobs{key === 'all' ? '' : `?status=${key}`}">
      {t(labelKey)}{#if key === 'all' || data.counts[key]}<span class="mute"> ({key === 'all' ? data.total : data.counts[key]})</span>{/if}
    </a>
  {/each}
</div>

{#if data.jobs.length === 0}
  <div class="empty">
    <h3>{t('jobs.emptyTitle')}</h3>
    <p>{t('jobs.emptyBody')}</p>
    <a class="btn ghost" href="/create/topic">{t('dashboard.newShort')}</a>
  </div>
{:else}
  <div class="table-wrap">
    <table class="data">
      <thead><tr><th>{t('table.job')}</th><th>{t('table.video')}</th><th>{t('table.status')}</th><th>{t('table.stage')}</th><th>{t('table.attempt')}</th><th>{t('table.cost')}</th><th>{t('table.started')}</th><th>{t('table.finished')}</th><th></th></tr></thead>
      <tbody>
        {#each data.jobs as job}
          <tr>
            <td class="mono"><a href="/jobs/{job.id}">#{job.id}</a></td>
            <td>{#if job.video_id}<a href="/videos/{job.video_id}">{truncate(job.video_title ?? '—', 44)}</a>{:else}—{/if}</td>
            <td><Tag status={job.status} /></td>
            <td class="mono">{job.stage ?? '—'}</td>
            <td class="mute">{job.attempt}</td>
            <td class="mute nowrap">{money(job.cost_estimate)}</td>
            <td class="mute nowrap">{fmtDate(job.started_at, data.locale)}</td>
            <td class="mute nowrap">{fmtDate(job.finished_at, data.locale)}</td>
            <td class="actions">
              {#if job.status === 'failed' || job.status === 'cancelled'}
                <form method="POST" action="?/retry" class="inline-form">
                  <input type="hidden" name="id" value={job.id} />
                  <button class="btn ghost xs">{t('jobs.retry')}</button>
                </form>
              {:else if job.status === 'queued' || job.status === 'running' || job.status === 'awaiting_review'}
                <form method="POST" action="?/cancel" class="inline-form">
                  <input type="hidden" name="id" value={job.id} />
                  <button class="btn danger xs">{t('jobs.cancel')}</button>
                </form>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}
