<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import Icon from '#lib/components/Icon.svelte';
  import Tag from '#lib/components/Tag.svelte';
  import { fmtDate, fmtDuration, money, truncate } from '#lib/format.js';

  let { data, form } = $props();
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

<svelte:head><title>Job #{job.id} · Afuy Webkit</title></svelte:head>

<div class="breadcrumb"><a href="/jobs">Job</a><span class="crumb-sep">/</span><span>#{job.id}</span></div>

<div class="page-head">
  <div class="titles">
    <h1>Job #{job.id}</h1>
    <div class="row" style="margin-top:8px">
      <Tag status={job.status} />
      <span class="mute small">tahap <span class="mono">{job.stage ?? '—'}</span> · percobaan {job.attempt} · biaya {money(job.cost_estimate)}</span>
    </div>
  </div>
  <div class="page-actions">
    {#if data.video}<a class="btn ghost" href="/videos/{data.video.id}">Buka video</a>{/if}
    {#if active || job.status === 'awaiting_review'}
      <form method="POST" action="?/cancel"><button class="btn danger"><Icon name="close" /> Batalkan</button></form>
    {:else}
      <form method="POST" action="?/retry"><button class="btn secondary"><Icon name="renew" /> Ulangi dari tahap gagal</button></form>
    {/if}
  </div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}
{#if job.error_safe}<div class="banner error" role="alert"><Icon name="error--filled" /><div class="banner-body error-note">{job.error_safe}</div></div>{/if}

<div style="display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px" class="job-layout">
  <div>
    <div class="panel">
      <div class="panel-head"><h2>Log</h2><span class="mute small">tanpa secret</span></div>
      {#if job.log}
        <pre class="log">{job.log}</pre>
      {:else}
        <div class="panel-body mute">Belum ada log.</div>
      {/if}
    </div>

    <div class="panel" style="margin-top:16px">
      <div class="panel-head"><h2>Tahap</h2><span class="mute small">{data.stages.length} tercatat</span></div>
      <div class="panel-body tight">
        {#if data.stages.length === 0}
          <div class="panel-body mute">Job belum mulai.</div>
        {:else}
          <table class="data">
            <thead><tr><th>Tahap</th><th>Status</th><th>Durasi</th><th>Mulai</th><th>Selesai</th></tr></thead>
            <tbody>
              {#each data.stages as stage}
                <tr>
                  <td class="mono">{stage.name}</td>
                  <td><Tag status={stage.status} /></td>
                  <td class="mute nowrap">{fmtDuration(stage.duration_ms)}</td>
                  <td class="mute nowrap">{fmtDate(stage.started_at)}</td>
                  <td class="mute nowrap">{fmtDate(stage.finished_at)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
      </div>
    </div>

    {#if payload.feedback}
      <div class="panel" style="margin-top:16px">
        <div class="panel-head"><h2>Feedback reviewer</h2></div>
        <div class="panel-body"><p style="margin:0;white-space:pre-wrap">{payload.feedback}</p></div>
      </div>
    {/if}
  </div>

  <aside class="stack">
    <div class="card">
      <table class="kv">
      <tbody>
        <tr><th>Video</th><td>{#if data.video}<a href="/videos/{data.video.id}">{truncate(data.video.title, 40)}</a>{:else}—{/if}</td></tr>
        <tr><th>Dibuat</th><td>{fmtDate(job.created_at)}</td></tr>
        <tr><th>Mulai</th><td>{fmtDate(job.started_at)}</td></tr>
        <tr><th>Selesai</th><td>{fmtDate(job.finished_at)}</td></tr>
      </tbody>
      </table>
    </div>

    {#if data.stats}
      <div class="card">
        <h3 style="margin-bottom:8px">Pemakaian</h3>
        <table class="kv">
        <tbody>
          <tr><th>Token</th><td>{data.stats.tokens_in} / {data.stats.tokens_out}</td></tr>
          <tr><th>TTS</th><td>{data.stats.tts_chars} karakter</td></tr>
          <tr><th>Gambar</th><td>{data.stats.images}</td></tr>
          <tr><th>Render</th><td>{fmtDuration(data.stats.render_ms)}</td></tr>
          <tr><th>CPU</th><td>{data.stats.cpu ?? '—'}%</td></tr>
          <tr><th>Memori</th><td>{data.stats.mem_mb ?? '—'} MB</td></tr>
        </tbody>
        </table>
      </div>
    {/if}

    {#if toolchain}
      <div class="card">
        <h3 style="margin-bottom:8px">Toolchain</h3>
        <p class="mono small" style="margin:0 0 6px">commit {toolchain.commit ?? '?'}</p>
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
