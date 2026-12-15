<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import Icon from '#lib/components/Icon.svelte';
  import Tag from '#lib/components/Tag.svelte';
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

<svelte:head><title>{t('job.pageTitle', { id: job.id })}</title></svelte:head>

<div class="breadcrumb"><a href="/jobs">{t('nav.jobs')}</a><span class="crumb-sep">/</span><span>#{job.id}</span></div>

<div class="page-head">
  <div class="titles">
    <h1>{t('job.heading', { id: job.id })}</h1>
    <div class="row" style="margin-top:8px">
      <Tag status={job.status} />
      <span class="mute small">{t('job.stageLabel', { stage: job.stage ?? '—', attempt: job.attempt, cost: money(job.cost_estimate) })}</span>
    </div>
  </div>
  <div class="page-actions">
    {#if data.video}<a class="btn ghost" href="/videos/{data.video.id}">{t('job.openVideo')}</a>{/if}
    {#if active || job.status === 'awaiting_review'}
      <form method="POST" action="?/cancel"><button class="btn danger"><Icon name="close" /> {t('job.cancel')}</button></form>
    {:else}
      <form method="POST" action="?/retry"><button class="btn secondary"><Icon name="renew" /> {t('job.retry')}</button></form>
    {/if}
  </div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}
{#if job.error_safe}<div class="banner error" role="alert"><Icon name="error--filled" /><div class="banner-body error-note">{job.error_safe}</div></div>{/if}

<div style="display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px" class="job-layout">
  <div>
    <div class="panel">
      <div class="panel-head"><h2>{t('job.logTitle')}</h2><span class="mute small">{t('job.noSecret')}</span></div>
      {#if job.log}
        <pre class="log">{job.log}</pre>
      {:else}
        <div class="panel-body mute">{t('job.noLog')}</div>
      {/if}
    </div>

    <div class="panel" style="margin-top:16px">
      <div class="panel-head"><h2>{t('job.stagesTitle')}</h2><span class="mute small">{t('job.recorded', { n: data.stages.length })}</span></div>
      <div class="panel-body tight">
        {#if data.stages.length === 0}
          <div class="panel-body mute">{t('job.notStarted')}</div>
        {:else}
          <table class="data">
            <thead><tr><th>{t('table.stage')}</th><th>{t('table.status')}</th><th>{t('table.duration')}</th><th>{t('table.started')}</th><th>{t('table.finished')}</th></tr></thead>
            <tbody>
              {#each data.stages as stage}
                <tr>
                  <td class="mono">{stage.name}</td>
                  <td><Tag status={stage.status} /></td>
                  <td class="mute nowrap">{fmtDuration(stage.duration_ms, data.locale)}</td>
                  <td class="mute nowrap">{fmtDate(stage.started_at, data.locale)}</td>
                  <td class="mute nowrap">{fmtDate(stage.finished_at, data.locale)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
      </div>
    </div>

    {#if payload.feedback}
      <div class="panel" style="margin-top:16px">
        <div class="panel-head"><h2>{t('job.feedbackTitle')}</h2></div>
        <div class="panel-body"><p style="margin:0;white-space:pre-wrap">{payload.feedback}</p></div>
      </div>
    {/if}
  </div>

  <aside class="stack">
    <div class="card">
      <table class="kv">
      <tbody>
        <tr><th>{t('job.meta.video')}</th><td>{#if data.video}<a href="/videos/{data.video.id}">{truncate(data.video.title, 40)}</a>{:else}—{/if}</td></tr>
        <tr><th>{t('job.meta.created')}</th><td>{fmtDate(job.created_at, data.locale)}</td></tr>
        <tr><th>{t('job.meta.started')}</th><td>{fmtDate(job.started_at, data.locale)}</td></tr>
        <tr><th>{t('job.meta.finished')}</th><td>{fmtDate(job.finished_at, data.locale)}</td></tr>
      </tbody>
      </table>
    </div>

    {#if data.stats}
      <div class="card">
        <h3 style="margin-bottom:8px">{t('job.usage.title')}</h3>
        <table class="kv">
        <tbody>
          <tr><th>{t('job.usage.token')}</th><td>{data.stats.tokens_in} / {data.stats.tokens_out}</td></tr>
          <tr><th>{t('job.usage.tts')}</th><td>{t('common.characters', { n: data.stats.tts_chars })}</td></tr>
          <tr><th>{t('job.usage.images')}</th><td>{data.stats.images}</td></tr>
          <tr><th>{t('job.usage.render')}</th><td>{fmtDuration(data.stats.render_ms, data.locale)}</td></tr>
          <tr><th>{t('job.usage.cpu')}</th><td>{data.stats.cpu ?? '—'}%</td></tr>
          <tr><th>{t('job.usage.memory')}</th><td>{data.stats.mem_mb ?? '—'} MB</td></tr>
        </tbody>
        </table>
      </div>
    {/if}

    {#if toolchain}
      <div class="card">
        <h3 style="margin-bottom:8px">{t('job.toolchainTitle')}</h3>
        <p class="mono small" style="margin:0 0 6px">{t('job.commit', { value: toolchain.commit ?? '?' })}</p>
        <ul class="list-clean">
          {#each Object.entries(toolchain.versions) as [key, value]}
            <li><span class="mono small">{key}</span><span class="mute small">{value}</span></li>
          {/each}
        </ul>
      </div>
    {/if}
  </aside>
</div>

<style>
  @media (max-width: 1000px) { .job-layout { grid-template-columns: 1fr !important; } }
</style>
