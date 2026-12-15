<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import Icon from '#lib/components/Icon.svelte';
  import Tag from '#lib/components/Tag.svelte';
  import { fmtDate, money, truncate } from '#lib/format.js';

  let { data, form } = $props();

  const tabs = [
    ['all', 'Semua'],
    ['queued', 'Antre'],
    ['running', 'Berjalan'],
    ['awaiting_review', 'Tunggu review'],
    ['done', 'Selesai'],
    ['failed', 'Gagal'],
    ['cancelled', 'Dibatalkan']
  ] as const;

  const active = $derived(data.jobs.some((job: { status: string }) => ['queued', 'running'].includes(job.status)));
  onMount(() => {
    const timer = setInterval(() => { if (active) invalidateAll(); }, 3000);
    return () => clearInterval(timer);
  });
</script>

<svelte:head><title>Job · Afuy Webkit</title></svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>Job</h1>
    <p class="sub">Satu worker, satu render pada satu waktu. Log dan durasi per tahap tersimpan di sini.</p>
  </div>
  <div class="page-actions"><a class="btn ghost" href="/settings/runtime">Status runtime</a></div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}

<div class="tabs">
  {#each tabs as [key, label]}
    <a class="tab" class:active={data.status === key} href="/jobs{key === 'all' ? '' : `?status=${key}`}">
      {label}{#if key === 'all' || data.counts[key]}<span class="mute"> ({key === 'all' ? data.total : data.counts[key]})</span>{/if}
    </a>
  {/each}
</div>

{#if data.jobs.length === 0}
  <div class="empty">
    <h3>Tidak ada job</h3>
    <p>Job dibuat saat shorts baru diantrekan.</p>
    <a class="btn ghost" href="/videos/new">Buat shorts</a>
  </div>
{:else}
  <div class="table-wrap">
    <table class="data">
      <thead><tr><th>Job</th><th>Video</th><th>Status</th><th>Tahap</th><th>Coba</th><th>Biaya</th><th>Mulai</th><th>Selesai</th><th></th></tr></thead>
      <tbody>
        {#each data.jobs as job}
          <tr>
            <td class="mono"><a href="/jobs/{job.id}">#{job.id}</a></td>
            <td>{#if job.video_id}<a href="/videos/{job.video_id}">{truncate(job.video_title ?? '—', 44)}</a>{:else}—{/if}</td>
            <td><Tag status={job.status} /></td>
            <td class="mono">{job.stage ?? '—'}</td>
            <td class="mute">{job.attempt}</td>
            <td class="mute nowrap">{money(job.cost_estimate)}</td>
            <td class="mute nowrap">{fmtDate(job.started_at)}</td>
            <td class="mute nowrap">{fmtDate(job.finished_at)}</td>
            <td class="actions">
              {#if job.status === 'failed' || job.status === 'cancelled'}
                <form method="POST" action="?/retry" class="inline-form">
                  <input type="hidden" name="id" value={job.id} />
                  <button class="btn ghost xs">Ulangi</button>
                </form>
              {:else if job.status === 'queued' || job.status === 'running' || job.status === 'awaiting_review'}
                <form method="POST" action="?/cancel" class="inline-form">
                  <input type="hidden" name="id" value={job.id} />
                  <button class="btn danger xs">Batal</button>
                </form>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}
