<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import Icon from '#lib/components/Icon.svelte';
  import Tag from '#lib/components/Tag.svelte';
  import { fmtDate, fmtDuration, money, truncate } from '#lib/format.js';

  let { data, form } = $props();
  const video = $derived(data.video);
  const latest = $derived(data.latest);
  const canPlay = $derived(Boolean(video.output_path) && ['ready_for_review', 'approved', 'archived', 'changes_requested'].includes(video.status));
  const isActive = $derived(['queued', 'running', 'awaiting_review'].includes(video.status));
  const caption = $derived(data.assets.find((asset: { kind: string }) => asset.kind === 'narration') ?? null);
  onMount(() => {
    if (!data.polling) return;
    const timer = setInterval(() => invalidateAll(), 2500);
    return () => clearInterval(timer);
  });

  const audioLines = $derived(data.timeline?.lines ?? []);
  const totalVoice = $derived(data.timeline?.duration ?? null);
</script>

<svelte:head><title>{video.title} · Afuy Webkit</title></svelte:head>

<div class="breadcrumb"><a href="/videos">Video</a><span class="crumb-sep">/</span><span>{truncate(video.title, 60)}</span></div>

<div class="page-head">
  <div class="titles">
    <h1>{video.title}</h1>
    <div class="row" style="margin-top:8px">
      <Tag status={video.status} />
      <span class="mute small">{video.style_name} <span class="mono">v{video.style_version_no}</span> · {video.width}×{video.height} · {video.fps} fps</span>
    </div>
  </div>
  <div class="page-actions">
    {#if canPlay}
      <a class="btn secondary" href="/files/{video.output_path}" download><Icon name="download" /> Unduh MP4</a>
    {/if}
    {#if isActive}
      <form method="POST" action="?/cancel"><button class="btn danger"><Icon name="close" /> Batalkan</button></form>
    {/if}
  </div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}
{#if video.error_safe}<div class="banner error" role="alert"><Icon name="error--filled" /><div class="banner-body"><b>Job gagal.</b><div class="error-note">{video.error_safe}</div></div></div>{/if}

{#if video.status === 'awaiting_review'}
  <div class="banner warn" role="status">
    <Icon name="information" />
    <div class="banner-body">
      <b>Berhenti di storyboard.</b> Periksa still di bawah. Setujui untuk lanjut ke narasi, render, dan mux.
      <span class="mute small">Job di job #{latest?.id}.</span>
    </div>
  </div>
{/if}

<div style="display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;margin-top:16px" class="video-layout">
  <div>
    {#if canPlay}
      <div class="player-wrap">
        <video controls preload="metadata" poster={video.poster_path ? `/files/${video.poster_path}` : undefined} src="/files/{video.output_path}">
          <track kind="captions" label="Narasi" srclang={video.settings.language ?? 'id'} src={caption ? `/files/${caption.path}` : undefined} default />
        </video>
      </div>
    {:else if data.previews.length}
      <div class="panel">
        <div class="panel-head"><h2>Pratinjau storyboard</h2><span class="mute small">still 9:16 dari halaman film</span></div>
        <div class="panel-body">
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">
            {#each data.previews as preview}
              <a href={preview.url} target="_blank" rel="noreferrer"><img class="video-still" src={preview.url} alt={`Still ${preview.file}`} loading="lazy" /></a>
            {/each}
          </div>
        </div>
      </div>
    {:else}
      <div class="empty">
        <h3>{isActive ? 'Produksi berjalan' : 'Belum ada output'}</h3>
        <p>{isActive ? 'Halaman video menyegarkan diri tiap 2,5 detik. Pantau tahap di panel job.' : video.error_safe ?? 'Tidak ada still maupun MP4 untuk video ini.'}</p>
      </div>
    {/if}

    {#if video.status === 'awaiting_review'}
      <div class="panel" style="margin-top:16px">
        <div class="panel-head"><h2>Keputusan storyboard</h2></div>
        <div class="panel-body">
          <div class="btn-row">
            <form method="POST" action="?/resume"><button class="btn"><Icon name="checkmark--filled" /> Setujui & lanjutkan produksi</button></form>
          </div>
          <hr class="divider" />
          <form method="POST" action="?/requestChanges">
            <div class="field">
              <label for="note">Minta revisi</label>
              <textarea id="note" name="note" placeholder="Apa yang harus diubah? Catatan ini dikirim ke agent sebagai feedback."></textarea>
            </div>
            <p style="margin-top:8px"><button class="btn ghost"><Icon name="edit" /> Kirim revisi</button></p>
          </form>
        </div>
      </div>
    {/if}

    {#if video.status === 'ready_for_review'}
      <div class="panel" style="margin-top:16px">
        <div class="panel-head"><h2>Tinjau hasil</h2></div>
        <div class="panel-body">
          <div class="btn-row">
            <form method="POST" action="?/approve"><button class="btn"><Icon name="checkmark--filled" /> Setujui</button></form>
            <form method="POST" action="?/archive"><button class="btn ghost"><Icon name="archive" /> Arsipkan</button></form>
          </div>
          <hr class="divider" />
          <form method="POST" action="?/requestChanges">
            <div class="field">
              <label for="note">Minta ulang dengan catatan</label>
              <textarea id="note" name="note" placeholder="mis. tempo terlalu cepat di 6 detik pertama; pertegas teks judul"></textarea>
            </div>
            <p style="margin-top:8px"><button class="btn ghost"><Icon name="renew" /> Minta ulang</button></p>
          </form>
        </div>
      </div>
    {/if}

    {#if ['failed', 'cancelled', 'changes_requested'].includes(video.status)}
      <div class="panel" style="margin-top:16px">
        <div class="panel-head"><h2>Coba lagi</h2></div>
        <div class="panel-body">
          <p class="mute small" style="margin-top:0">
            Job baru memakai style yang dipin di video ini. Artefak job yang selesai dipakai ulang bila memakai job yang sama.
          </p>
          <form method="POST" action="?/retry"><button class="btn"><Icon name="renew" /> Antrekan ulang</button></form>
        </div>
      </div>
    {/if}

    {#if audioLines.length}
      <div class="panel" style="margin-top:16px">
        <div class="panel-head"><h2>Narasi</h2><span class="mute small">{audioLines.length} baris · {totalVoice ? `${totalVoice.toFixed(1)} s` : ''}</span></div>
        <div class="panel-body">
          {#each audioLines as line}
            <div class="audio-line">
              <span class="t">{line.start.toFixed(1)}–{line.end.toFixed(1)}</span>
              <span>{line.text}</span>
            </div>
          {/each}
        </div>
      </div>
    {/if}

    <div class="panel" style="margin-top:16px">
      <div class="panel-head"><h2>Riwayat job</h2></div>
      <div class="panel-body tight">
        <div class="table-wrap" style="border:0">
          <table class="data">
            <thead><tr><th>Job</th><th>Status</th><th>Tahap</th><th>Coba</th><th>Biaya</th><th>Dibuat</th><th></th></tr></thead>
            <tbody>
              {#each data.jobs as job}
                <tr>
                  <td class="mono"><a href="/jobs/{job.id}">#{job.id}</a></td>
                  <td><Tag status={job.status} /></td>
                  <td class="mono">{job.stage ?? '—'}</td>
                  <td class="mute">{job.attempt}</td>
                  <td class="mute">{money(job.cost_estimate)}</td>
                  <td class="mute nowrap">{fmtDate(job.created_at)}</td>
                  <td class="actions">
                    {#if ['failed', 'cancelled'].includes(job.status) && !isActive}
                      <form method="POST" action="?/retryJob">
                        <input type="hidden" name="jobId" value={job.id} />
                        <button class="btn ghost xs"><Icon name="renew" size={16} /> Lanjutkan job</button>
                      </form>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>
    </div>

    {#if latest && data.stages.length}
      <div class="panel" style="margin-top:16px">
        <div class="panel-head"><h2>Tahap job #{latest.id}</h2><span class="mute small">{money(latest.cost_estimate)}</span></div>
        <div class="panel-body tight">
          <table class="data">
            <thead><tr><th>Tahap</th><th>Status</th><th>Durasi</th><th>Artefak</th></tr></thead>
            <tbody>
              {#each data.stages as stage}
                <tr>
                  <td class="mono">{stage.name}</td>
                  <td><Tag status={stage.status} /></td>
                  <td class="mute nowrap">{fmtDuration(stage.duration_ms)}</td>
                  <td class="mute mono small">{stage.artifact_ref ?? '—'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>
    {/if}
  </div>

  <aside class="stack">
    <div class="card">
      <table class="kv">
      <tbody>
        <tr><th>Style</th><td><a href="/styles/{video.style_id}">{video.style_name}</a> <span class="mono">v{video.style_version_no}</span></td></tr>
        <tr><th>Preset</th><td>{video.preset_name ?? '—'} · {video.width}×{video.height} · {video.fps} fps</td></tr>
        <tr><th>Target durasi</th><td>{video.settings.duration_s ?? '—'} s</td></tr>
        <tr><th>Durasi final</th><td>{video.settings.actual_duration ? `${Number(video.settings.actual_duration).toFixed(1)} s` : '—'}</td></tr>
        <tr><th>Musik</th><td>{video.settings.music ? 'unggahan' : 'sesuai pengaturan studio'}</td></tr>
        <tr><th>Bahasa</th><td>{video.settings.language ?? '—'}</td></tr>
        <tr><th>Suara</th><td>{video.settings.voice ?? 'default provider'}</td></tr>
        <tr><th>Mode review</th><td>{video.settings.review_mode === false ? 'otomatis' : 'berhenti di storyboard'}</td></tr>
        <tr><th>Dibuat</th><td>{fmtDate(video.created_at)}</td></tr>
        <tr><th>Diperbarui</th><td>{fmtDate(video.updated_at)}</td></tr>
        <tr><th>Biaya job terakhir</th><td>{money(latest?.cost_estimate)}</td></tr>
      </tbody>
      </table>
    </div>

    {#if data.stats}
      <div class="card">
        <h3 style="margin-bottom:8px">Pemakaian</h3>
        <table class="kv">
        <tbody>
          <tr><th>Token</th><td>{data.stats.tokens_in} in / {data.stats.tokens_out} out</td></tr>
          <tr><th>TTS</th><td>{data.stats.tts_chars} karakter</td></tr>
          <tr><th>Gambar</th><td>{data.stats.images}</td></tr>
          <tr><th>Render</th><td>{fmtDuration(data.stats.render_ms)}</td></tr>
          <tr><th>CPU rata-rata</th><td>{data.stats.cpu ?? '—'}%</td></tr>
          <tr><th>Memori puncak</th><td>{data.stats.mem_mb ?? '—'} MB</td></tr>
        </tbody>
        </table>
      </div>
    {/if}

    {#if data.sources.length}
      <div class="card">
        <h3 style="margin-bottom:8px">Sumber fakta</h3>
        <ul class="list-clean">
          {#each data.sources as source}
            <li style="display:block">
              <a href={source.url} target="_blank" rel="noreferrer">{source.title ?? source.url}</a>
              {#if source.claim}<div class="mute small">{source.claim}</div>{/if}
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    {#if data.assets.length}
      <div class="card">
        <h3 style="margin-bottom:8px">Artefak</h3>
        <ul class="list-clean">
          {#each data.assets as asset}
            <li><span class="dot"></span><a href="/files/{asset.path}">{asset.kind}</a><span class="mute small mono">{asset.path}</span></li>
          {/each}
        </ul>
      </div>
    {/if}

    <div class="card">
      <h3 style="margin-bottom:8px">Brief</h3>
      <p class="mute small" style="white-space:pre-wrap;margin:0">{video.brief}</p>
    </div>

    {#if !isActive}
      <div class="card">
        <h3 style="margin-bottom:4px">Hapus</h3>
        <p class="mute small">Menghapus video, job, dan folder kerjanya dari disk. Tidak bisa dibatalkan.</p>
        <form method="POST" action="?/destroy">
          <button class="btn danger sm"><Icon name="trash-can" /> Hapus permanen</button>
        </form>
      </div>
    {/if}
  </aside>
</div>

<style>
  @media (max-width: 1000px) { .video-layout { grid-template-columns: 1fr !important; } }
</style>
