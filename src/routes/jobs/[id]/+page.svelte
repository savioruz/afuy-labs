<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import {
    Breadcrumb,
    BreadcrumbItem,
    Button,
    InlineNotification,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    Tile
  } from 'carbon-components-svelte';
  import Tag from '#lib/components/Tag.svelte';
  import { ICONS } from '#lib/icons.js';
  import { fmtDate, fmtDuration, money, truncate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';

  let { data, form } = $props();
  const t = useT();
  const job = $derived(data.job);
  const payload = $derived.by(() => {
    try {
      return JSON.parse(job.payload);
    } catch {
      return {};
    }
  });
  const toolchain = $derived(payload.toolchain ?? null);
  const active = $derived(['queued', 'running'].includes(job.status));

  onMount(() => {
    if (!data.polling) return;
    const timer = setInterval(() => invalidateAll(), 2500);
    return () => clearInterval(timer);
  });
</script>

<svelte:head>
  <title>{t('job.pageTitle', { id: job.id })}</title>
</svelte:head>

<Breadcrumb noTrailingSlash style="margin-bottom:12px">
  <BreadcrumbItem href="/jobs">{t('nav.jobs')}</BreadcrumbItem>
  <BreadcrumbItem isCurrentPage>#{job.id}</BreadcrumbItem>
</Breadcrumb>

<div class="page-head">
  <div class="titles">
    <h1>{t('job.heading', { id: job.id })}</h1>
    <div class="row" style="margin-top:8px">
      <Tag status={job.status} />
      <span class="mute small">
        {t('job.stageLabel', { stage: job.stage ?? '—', attempt: job.attempt, cost: money(job.cost_estimate) })}
      </span>
    </div>
  </div>
  <div class="page-actions">
    {#if data.video}<Button href="/videos/{data.video.id}" kind="ghost">{t('job.openVideo')}</Button>{/if}
    {#if active || job.status === 'awaiting_review'}
      <form method="POST" action="?/cancel"><Button type="submit" kind="danger" icon={ICONS.close}>{t('job.cancel')}</Button></form>
    {:else}
      <form method="POST" action="?/retry"><Button type="submit" kind="secondary" icon={ICONS.renew}>{t('job.retry')}</Button></form>
    {/if}
  </div>
</div>

{#if form?.ok}<InlineNotification kind="success" lowContrast hideCloseButton subtitle={form.ok} />{/if}
{#if form?.error}<InlineNotification kind="error" lowContrast hideCloseButton role="alert" subtitle={form.error} />{/if}
{#if job.error_safe}
  <InlineNotification kind="error" lowContrast hideCloseButton role="alert">
    <svelte:fragment slot="subtitleChildren"><span style="white-space:pre-wrap">{job.error_safe}</span></svelte:fragment>
  </InlineNotification>
{/if}

<div style="display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px" class="job-layout">
  <div>
    <Tile>
      <div class="tile-head">
        <h2>{t('job.logTitle')}</h2>
        <span class="mute small">{t('job.noSecret')}</span>
      </div>
      {#if job.log}
        <pre class="log">{job.log}</pre>
      {:else}
        <p class="mute" style="margin:0">{t('job.noLog')}</p>
      {/if}
    </Tile>

    <Tile style="margin-top:16px">
      <div class="tile-head">
        <h2>{t('job.stagesTitle')}</h2>
        <span class="mute small">{t('job.recorded', { n: data.stages.length })}</span>
      </div>
      {#if data.stages.length === 0}
        <p class="mute" style="margin:0">{t('job.notStarted')}</p>
      {:else}
        <Table size="compact">
          <TableHead>
            <TableRow>
              <TableHeader>{t('table.stage')}</TableHeader>
              <TableHeader>{t('table.status')}</TableHeader>
              <TableHeader>{t('table.duration')}</TableHeader>
              <TableHeader>{t('table.started')}</TableHeader>
              <TableHeader>{t('table.finished')}</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {#each data.stages as stage}
              <TableRow>
                <TableCell class="mono">{stage.name}</TableCell>
                <TableCell><Tag status={stage.status} /></TableCell>
                <TableCell class="mute nowrap">{fmtDuration(stage.duration_ms, data.locale)}</TableCell>
                <TableCell class="mute nowrap">{fmtDate(stage.started_at, data.locale)}</TableCell>
                <TableCell class="mute nowrap">{fmtDate(stage.finished_at, data.locale)}</TableCell>
              </TableRow>
            {/each}
          </TableBody>
        </Table>
      {/if}
    </Tile>

    {#if payload.feedback}
      <Tile style="margin-top:16px">
        <div class="tile-head"><h2>{t('job.feedbackTitle')}</h2></div>
        <p style="margin:0;white-space:pre-wrap">{payload.feedback}</p>
      </Tile>
    {/if}
  </div>

  <aside class="stack">
    <Tile>
      <table class="kv">
        <tbody>
          <tr>
            <th>{t('job.meta.video')}</th>
            <td>
              {#if data.video}<a href="/videos/{data.video.id}">{truncate(data.video.title, 40)}</a>{:else}—{/if}
            </td>
          </tr>
          <tr>
            <th>{t('job.meta.created')}</th>
            <td>{fmtDate(job.created_at, data.locale)}</td>
          </tr>
          <tr>
            <th>{t('job.meta.started')}</th>
            <td>{fmtDate(job.started_at, data.locale)}</td>
          </tr>
          <tr>
            <th>{t('job.meta.finished')}</th>
            <td>{fmtDate(job.finished_at, data.locale)}</td>
          </tr>
        </tbody>
      </table>
    </Tile>

    {#if data.stats}
      <Tile>
        <h3 style="margin-bottom:8px">{t('job.usage.title')}</h3>
        <table class="kv">
          <tbody>
            <tr>
              <th>{t('job.usage.token')}</th>
              <td>{data.stats.tokens_in} / {data.stats.tokens_out}</td>
            </tr>
            <tr>
              <th>{t('job.usage.tts')}</th>
              <td>{t('common.characters', { n: data.stats.tts_chars })}</td>
            </tr>
            <tr>
              <th>{t('job.usage.images')}</th>
              <td>{data.stats.images}</td>
            </tr>
            <tr>
              <th>{t('job.usage.render')}</th>
              <td>{fmtDuration(data.stats.render_ms, data.locale)}</td>
            </tr>
            <tr>
              <th>{t('job.usage.cpu')}</th>
              <td>{data.stats.cpu ?? '—'}%</td>
            </tr>
            <tr>
              <th>{t('job.usage.memory')}</th>
              <td>{data.stats.mem_mb ?? '—'} MB</td>
            </tr>
          </tbody>
        </table>
      </Tile>
    {/if}

    {#if toolchain}
      <Tile>
        <h3 style="margin-bottom:8px">{t('job.toolchainTitle')}</h3>
        <p class="mono small" style="margin:0 0 6px">{t('job.commit', { value: toolchain.commit ?? '?' })}</p>
        <ul class="list-clean">
          {#each Object.entries(toolchain.versions) as [key, value]}
            <li><span class="mono small">{key}</span><span class="mute small">{value}</span></li>
          {/each}
        </ul>
      </Tile>
    {/if}
  </aside>
</div>

<style>
  .tile-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .tile-head h2 {
    font-size: 16px;
  }
  @media (max-width: 1000px) {
    .job-layout {
      grid-template-columns: 1fr !important;
    }
  }
</style>
