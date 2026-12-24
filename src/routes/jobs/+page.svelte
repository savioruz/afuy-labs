<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import {
    Button,
    EmptyState,
    InlineNotification,
    Tab,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
    Tabs
  } from 'carbon-components-svelte';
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
    const timer = setInterval(() => {
      if (active) invalidateAll();
    }, 3000);
    return () => clearInterval(timer);
  });
</script>

<svelte:head>
  <title>{t('jobs.pageTitle')}</title>
</svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>{t('jobs.title')}</h1>
    <p class="sub">{t('jobs.sub')}</p>
  </div>
  <div class="page-actions"><Button href="/settings/runtime" kind="ghost">{t('jobs.runtime')}</Button></div>
</div>

{#if form?.ok}<InlineNotification kind="success" lowContrast hideCloseButton subtitle={form.ok} />{/if}
{#if form?.error}<InlineNotification kind="error" lowContrast hideCloseButton role="alert" subtitle={form.error} />{/if}

<Tabs navigation aria-label={t('nav.jobs')} selectedId="jobs-tab-{data.status}">
  {#each tabs as [key, labelKey] (key)}
    <Tab id="jobs-tab-{key}" href="/jobs{key === 'all' ? '' : `?status=${key}`}">
      {t(labelKey)}{#if key === 'all' || data.counts[key]}<span class="mute">({key === 'all' ? data.total : data.counts[key]})</span>{/if}
    </Tab>
  {/each}
</Tabs>

<div style="margin-top:16px">
  {#if data.jobs.length === 0}
    <EmptyState titleText={t('jobs.emptyTitle')} subtitleText={t('jobs.emptyBody')}>
      <Button href="/create/topic" kind="ghost">{t('dashboard.newShort')}</Button>
    </EmptyState>
  {:else}
    <TableContainer>
      <Table>
        <TableHead>
          <TableRow>
            <TableHeader>{t('table.job')}</TableHeader>
            <TableHeader>{t('table.video')}</TableHeader>
            <TableHeader>{t('table.status')}</TableHeader>
            <TableHeader>{t('table.stage')}</TableHeader>
            <TableHeader>{t('table.attempt')}</TableHeader>
            <TableHeader>{t('table.cost')}</TableHeader>
            <TableHeader>{t('table.started')}</TableHeader>
            <TableHeader>{t('table.finished')}</TableHeader>
            <TableHeader></TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {#each data.jobs as job}
            <TableRow>
              <TableCell class="mono"><a href="/jobs/{job.id}">#{job.id}</a></TableCell>
              <TableCell>
                {#if job.video_id}<a href="/videos/{job.video_id}">{truncate(job.video_title ?? '—', 44)}</a>{:else}—{/if}
              </TableCell>
              <TableCell><Tag status={job.status} /></TableCell>
              <TableCell class="mono">{job.stage ?? '—'}</TableCell>
              <TableCell class="mute">{job.attempt}</TableCell>
              <TableCell class="mute nowrap">{money(job.cost_estimate)}</TableCell>
              <TableCell class="mute nowrap">{fmtDate(job.started_at, data.locale)}</TableCell>
              <TableCell class="mute nowrap">{fmtDate(job.finished_at, data.locale)}</TableCell>
              <TableCell style="text-align:right;white-space:nowrap">
                {#if job.status === 'failed' || job.status === 'cancelled'}
                  <form method="POST" action="?/retry" class="inline-form">
                    <input type="hidden" name="id" value={job.id} />
                    <Button type="submit" kind="ghost" size="small">{t('jobs.retry')}</Button>
                  </form>
                {:else if job.status === 'queued' || job.status === 'running' || job.status === 'awaiting_review'}
                  <form method="POST" action="?/cancel" class="inline-form">
                    <input type="hidden" name="id" value={job.id} />
                    <Button type="submit" kind="danger-tertiary" size="small">{t('jobs.cancel')}</Button>
                  </form>
                {/if}
              </TableCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </TableContainer>
  {/if}
</div>
