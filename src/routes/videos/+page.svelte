<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import Tag from '#lib/components/Tag.svelte';
  import { fmtDate, money, truncate } from '#lib/format.js';

  let { data } = $props();

  const tabs = [
    ['all', 'Semua'],
    ['queued', 'Antre'],
    ['running', 'Berjalan'],
    ['awaiting_review', 'Tunggu storyboard'],
    ['ready_for_review', 'Siap ditinjau'],
    ['approved', 'Disetujui'],
    ['failed', 'Gagal']
  ] as const;
</script>

<svelte:head><title>Video · Afuy Webkit</title></svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>Pustaka video</h1>
    <p class="sub">Semua shorts beserta versi style, pengaturan, dan biaya produksinya.</p>
  </div>
  <div class="page-actions"><a class="btn" href="/videos/new"><Icon name="add" /> Buat shorts</a></div>
</div>

<div class="tabs">
  {#each tabs as [key, label]}
    <a class="tab" class:active={data.status === key} href="/videos{key === 'all' ? '' : `?status=${key}`}">
      {label}{#if data.counts[key] ?? (key === 'all' ? data.total : 0)}<span class="mute"> ({key === 'all' ? data.total : data.counts[key]})</span>{/if}
    </a>
  {/each}
</div>

<form method="GET" class="card" style="margin-bottom:16px">
  <div class="field-row">
    <input type="hidden" name="status" value={data.status} />
    <div class="field" style="flex:1 1 260px">
      <label for="q">Cari judul atau brief</label>
      <input id="q" name="q" type="search" value={data.q} placeholder="mis. erupsi Merapi" />
    </div>
    <button class="btn ghost">Cari</button>
    {#if data.q}<a class="mute small" href="/videos?status={data.status}">reset</a>{/if}
  </div>
</form>

{#if data.videos.length === 0}
  <div class="empty">
    <h3>{data.total === 0 ? 'Belum ada video' : 'Tidak ada video di filter ini'}</h3>
    <p>{data.total === 0 ? 'Mulai dari brief: pilih style, tentukan durasi, lalu biarkan agent menulis halaman filmnya.' : 'Coba filter atau kata kunci lain.'}</p>
    {#if data.total === 0}<a class="btn" href="/videos/new">Buat shorts pertama</a>{/if}
  </div>
{:else}
  <div class="table-wrap">
    <table class="data">
      <thead><tr><th>Video</th><th>Status</th><th>Style</th><th>Format</th><th>Biaya</th><th>Dibuat</th></tr></thead>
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
            <td class="mute nowrap">{fmtDate(video.created_at)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}
