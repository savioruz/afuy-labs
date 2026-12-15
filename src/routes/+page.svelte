<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import Tag from '#lib/components/Tag.svelte';
  import { fmtDate, money, truncate } from '#lib/format.js';

  let { data } = $props();

  const missing = $derived(data.check.checks.filter((c: { ok: boolean }) => !c.ok));
  const noRoutes = $derived(!data.routes.agent || !data.routes.tts);
</script>

<svelte:head><title>Beranda · Afuy Webkit</title></svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>Beranda</h1>
    <p class="sub">Produksi shorts vertikal dari style Lemo-Opuscar. Brief masuk, MP4 keluar, setiap langkah tercatat.</p>
  </div>
  <div class="page-actions">
    <a class="btn" href="/videos/new"><Icon name="add" /> Buat shorts</a>
    <a class="btn secondary" href="/review">Tinjauan ({data.counts.review})</a>
  </div>
</div>

{#if !data.check.ok}
  <div class="banner warn" role="alert">
    <Icon name="warning--filled" />
    <div class="banner-body">
      <b>Toolchain belum lengkap.</b>
      Job akan ditolak di tahap preflight sampai ini beres.
      <div class="small" style="margin-top:4px">
        {missing.map((c: { label: string; detail: string }) => `${c.label}: ${c.detail}`).join(' · ')}
      </div>
      <p style="margin:6px 0 0"><a href="/settings/runtime">Lihat status runtime →</a></p>
    </div>
  </div>
{/if}

{#if noRoutes}
  <div class="banner warn" role="status">
    <Icon name="information" />
    <div class="banner-body">
      <b>Route provider belum lengkap.</b>
      {!data.routes.agent ? 'LLM/agent ' : ''}{!data.routes.tts ? 'text-to-speech ' : ''}belum punya provider + API key.
      <a href="/settings/providers">Atur provider →</a>
    </div>
  </div>
{/if}

<div class="grid cols-4" style="margin-top:16px">
  <div class="stat">
    <div class="label">Aktif</div>
    <div class="value">{data.counts.active}</div>
    <div class="hint">antre + berjalan</div>
  </div>
  <div class="stat">
    <div class="label">Tunggu storyboard</div>
    <div class="value">{data.counts.awaiting}</div>
    <div class="hint">mode review</div>
  </div>
  <div class="stat">
    <div class="label">Siap ditinjau</div>
    <div class="value">{data.counts.review}</div>
    <div class="hint"><a href="/review">buka antrean tinjauan</a></div>
  </div>
  <div class="stat">
    <div class="label">Disetujui</div>
    <div class="value">{data.counts.approved}</div>
    <div class="hint">final di pustaka</div>
  </div>
</div>

<section class="section">
  <div class="section-head">
    <h2>Job aktif</h2>
    <a class="mute small" href="/jobs">semua job →</a>
  </div>
  {#if data.active.length === 0}
    <div class="empty">
      <h3>Tidak ada job berjalan</h3>
      <p>Antrean kosong. Mulai shorts baru untuk mengisi.</p>
      <a class="btn" href="/videos/new">Buat shorts</a>
    </div>
  {:else}
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Job</th><th>Video</th><th>Status</th><th>Tahap</th><th>Dibuat</th></tr></thead>
        <tbody>
          {#each data.active as job}
            <tr>
              <td class="mono"><a href="/jobs/{job.id}">#{job.id}</a></td>
              <td><a href="/videos/{job.video_id}">{truncate(job.title ?? '—', 60)}</a></td>
              <td><Tag status={job.status} /></td>
              <td class="mono">{job.stage ?? '—'}</td>
              <td class="mute nowrap">{fmtDate(job.created_at)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

{#if data.failures.length}
  <section class="section">
    <div class="section-head"><h2>Gagal terakhir</h2><span class="tag red">perlu perhatian</span></div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Job</th><th>Video</th><th>Pesan</th><th>Waktu</th></tr></thead>
        <tbody>
          {#each data.failures as job}
            <tr>
              <td class="mono"><a href="/jobs/{job.id}">#{job.id}</a></td>
              <td><a href="/videos/{job.video_id}">{truncate(job.title ?? '—', 40)}</a></td>
              <td class="mute">{truncate(job.error_safe ?? '—', 110)}</td>
              <td class="mute nowrap">{fmtDate(job.finished_at)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>
{/if}

<section class="section">
  <div class="section-head">
    <h2>Video terbaru</h2>
    <a class="mute small" href="/videos">pustaka video →</a>
  </div>
  {#if data.videos.length === 0}
    <div class="empty">
      <h3>Belum ada video</h3>
      <p>Pilih style, tulis brief, lalu jalankan produksi. MP4 dan artefaknya tersimpan lokal.</p>
      <a class="btn" href="/videos/new">Buat shorts pertama</a>
    </div>
  {:else}
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>Video</th><th>Status</th><th>Style</th><th>Biaya</th><th>Dibuat</th></tr></thead>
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
                    <a href="/videos/{video.id}">{truncate(video.title, 60)}</a>
                    <div class="mute small">{video.width}×{video.height} · {video.fps} fps · target {video.settings.duration_s ?? '—'} s</div>
                  </span>
                </div>
              </td>
              <td><Tag status={video.status} /></td>
              <td class="mute">{video.style_name} <span class="mono">v{video.style_version_no}</span></td>
              <td class="mute nowrap">{money(video.cost_estimate)}</td>
              <td class="mute nowrap">{fmtDate(video.created_at)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

<section class="section">
  <div class="section-head"><h2>Runtime</h2><a class="mute small" href="/settings/runtime">detail →</a></div>
  <div class="preflight">
    {#each data.check.checks as c}
      <div class="preflight-row">
        <span>{#if c.ok}<Icon name="checkmark--filled" size={16} />{:else}<Icon name="warning--filled" size={16} />{/if}</span>
        <div><b>{c.label}</b><div class="detail">{c.detail}</div></div>
        <span class="tag {c.ok ? 'green' : 'red'}">{c.ok ? 'siap' : 'kurang'}</span>
      </div>
    {/each}
  </div>
</section>
