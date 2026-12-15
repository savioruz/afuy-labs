<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import Icon from '#lib/components/Icon.svelte';
  import Tag from '#lib/components/Tag.svelte';
  import { fmtDate, fmtDuration, money, truncate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';
  import type { MessageKey } from '#lib/i18n/index.ts';

  let { data, form } = $props();
  const t = useT();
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

<div class="breadcrumb"><a href="/videos">{t('nav.videos')}</a><span class="crumb-sep">/</span><span>{truncate(video.title, 60)}</span></div>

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
      <a class="btn secondary" href="/files/{video.output_path}" download><Icon name="download" /> {t('video.download')}</a>
    {/if}
    {#if isActive}
      <form method="POST" action="?/cancel"><button class="btn danger"><Icon name="close" /> {t('video.cancel')}</button></form>
    {/if}
  </div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}
{#if video.error_safe}<div class="banner error" role="alert"><Icon name="error--filled" /><div class="banner-body"><b>{t('video.jobFailed')}</b><div class="error-note">{video.error_safe}</div></div></div>{/if}

{#if video.status === 'awaiting_review'}
  <div class="banner warn" role="status">
    <Icon name="information" />
    <div class="banner-body">
      <b>{t('video.awaitingTitle')}</b> {t('video.awaitingBody')}
      <span class="mute small">{t('video.awaitingJob', { id: latest?.id ?? '' })}</span>
    </div>
  </div>
{/if}

<div style="display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;margin-top:16px" class="video-layout">
  <div>
    {#if canPlay}
      <div class="player-wrap">
        <video controls preload="metadata" poster={video.poster_path ? `/files/${video.poster_path}` : undefined} src="/files/{video.output_path}">
          <track kind="captions" label={t('video.captionsTrack')} srclang={video.settings.language ?? 'id'} src={caption ? `/files/${caption.path}` : undefined} default />
        </video>
      </div>
    {:else if data.previews.length}
      <div class="panel">
        <div class="panel-head"><h2>{t('video.storyboardTitle')}</h2><span class="mute small">{t('video.storyboardHint')}</span></div>
        <div class="panel-body">
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">
            {#each data.previews as preview}
              <a href={preview.url} target="_blank" rel="noreferrer"><img class="video-still" src={preview.url} alt={t('video.stillAlt', { file: preview.file })} loading="lazy" /></a>
            {/each}
          </div>
        </div>
      </div>
    {:else}
      <div class="empty">
        <h3>{isActive ? t('video.runningTitle') : t('video.noOutputTitle')}</h3>
        <p>{isActive ? t('video.runningBody') : video.error_safe ?? t('video.noOutputBody')}</p>
      </div>
    {/if}

    {#if video.status === 'awaiting_review'}
      <div class="panel" style="margin-top:16px">
        <div class="panel-head"><h2>{t('video.decisionTitle')}</h2></div>
        <div class="panel-body">
          <div class="btn-row">
            <form method="POST" action="?/resume"><button class="btn"><Icon name="checkmark--filled" /> {t('video.approveContinue')}</button></form>
          </div>
          <hr class="divider" />
          <form method="POST" action="?/requestChanges">
            <div class="field">
              <label for="note">{t('video.requestRevision')}</label>
              <textarea id="note" name="note" placeholder={t('video.notePlaceholder')}></textarea>
            </div>
            <p style="margin-top:8px"><button class="btn ghost"><Icon name="edit" /> {t('video.sendRevision')}</button></p>
          </form>
        </div>
      </div>
    {/if}

    {#if video.status === 'ready_for_review'}
      <div class="panel" style="margin-top:16px">
        <div class="panel-head"><h2>{t('video.reviewTitle')}</h2></div>
        <div class="panel-body">
          <div class="btn-row">
            <form method="POST" action="?/approve"><button class="btn"><Icon name="checkmark--filled" /> {t('video.approve')}</button></form>
            <form method="POST" action="?/archive"><button class="btn ghost"><Icon name="archive" /> {t('video.archive')}</button></form>
          </div>
          <hr class="divider" />
          <form method="POST" action="?/requestChanges">
            <div class="field">
              <label for="note">{t('video.requestAgainLabel')}</label>
              <textarea id="note" name="note" placeholder={t('video.requestAgainPlaceholder')}></textarea>
            </div>
            <p style="margin-top:8px"><button class="btn ghost"><Icon name="renew" /> {t('video.requestAgain')}</button></p>
          </form>
        </div>
      </div>
    {/if}

    {#if ['failed', 'cancelled', 'changes_requested'].includes(video.status)}
      <div class="panel" style="margin-top:16px">
        <div class="panel-head"><h2>{t('video.retryTitle')}</h2></div>
        <div class="panel-body">
          <p class="mute small" style="margin-top:0">{t('video.retryBody')}</p>
          <form method="POST" action="?/retry"><button class="btn"><Icon name="renew" /> {t('video.requeue')}</button></form>
        </div>
      </div>
    {/if}

    {#if audioLines.length}
      <div class="panel" style="margin-top:16px">
        <div class="panel-head"><h2>{t('video.narrationTitle')}</h2><span class="mute small">{t('video.linesSummary', { n: audioLines.length })}{totalVoice ? ` · ${totalVoice.toFixed(1)} s` : ''}</span></div>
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
      <div class="panel-head"><h2>{t('video.jobHistoryTitle')}</h2></div>
      <div class="panel-body tight">
        <div class="table-wrap" style="border:0">
          <table class="data">
            <thead><tr><th>{t('table.job')}</th><th>{t('table.status')}</th><th>{t('table.stage')}</th><th>{t('table.attempt')}</th><th>{t('table.cost')}</th><th>{t('table.created')}</th><th></th></tr></thead>
            <tbody>
              {#each data.jobs as job}
                <tr>
                  <td class="mono"><a href="/jobs/{job.id}">#{job.id}</a></td>
                  <td><Tag status={job.status} /></td>
                  <td class="mono">{job.stage ?? '—'}</td>
                  <td class="mute">{job.attempt}</td>
                  <td class="mute">{money(job.cost_estimate)}</td>
                  <td class="mute nowrap">{fmtDate(job.created_at, data.locale)}</td>
                  <td class="actions">
                    {#if ['failed', 'cancelled'].includes(job.status) && !isActive}
                      <form method="POST" action="?/retryJob">
                        <input type="hidden" name="jobId" value={job.id} />
                        <button class="btn ghost xs"><Icon name="renew" size={16} /> {t('video.continueJob')}</button>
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
        <div class="panel-head"><h2>{t('video.jobStagesTitle', { id: latest.id })}</h2><span class="mute small">{money(latest.cost_estimate)}</span></div>
        <div class="panel-body tight">
          <table class="data">
            <thead><tr><th>{t('table.stage')}</th><th>{t('table.status')}</th><th>{t('table.duration')}</th><th>{t('table.artifact')}</th></tr></thead>
            <tbody>
              {#each data.stages as stage}
                <tr>
                  <td class="mono">{stage.name}</td>
                  <td><Tag status={stage.status} /></td>
                  <td class="mute nowrap">{fmtDuration(stage.duration_ms, data.locale)}</td>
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
        <tr><th>{t('video.meta.style')}</th><td><a href="/styles/{video.style_id}">{video.style_name}</a> <span class="mono">v{video.style_version_no}</span></td></tr>
        <tr><th>{t('video.meta.preset')}</th><td>{video.preset_name ?? '—'} · {video.width}×{video.height} · {video.fps} fps</td></tr>
        <tr><th>{t('video.meta.targetDuration')}</th><td>{video.settings.duration_s ?? '—'} s</td></tr>
        <tr><th>{t('video.meta.actualDuration')}</th><td>{video.settings.actual_duration ? `${Number(video.settings.actual_duration).toFixed(1)} s` : '—'}</td></tr>
        <tr><th>{t('video.meta.music')}</th><td>{video.settings.music ? t('video.meta.musicUploaded') : t('video.meta.musicStudio')}</td></tr>
        <tr><th>{t('video.meta.language')}</th><td>{video.settings.language ?? '—'}</td></tr>
        <tr><th>{t('video.meta.voice')}</th><td>{video.settings.voice ?? t('video.meta.voiceDefault')}</td></tr>
        <tr><th>{t('video.meta.photoSource')}</th><td>{video.settings.photo_source === 'user' ? t('video.meta.photoUser') : t('video.meta.photoWeb')}</td></tr>
        {#if video.niche_id}<tr><th>{t('video.meta.watermark')}</th><td>{video.settings.watermark === false ? t('video.meta.watermarkOff') : t('video.meta.watermarkOn')}</td></tr>{/if}
        <tr><th>{t('video.meta.reviewMode')}</th><td>{video.settings.review_mode === false ? t('video.meta.reviewAuto') : t('video.meta.reviewStoryboard')}</td></tr>
        <tr><th>{t('video.meta.created')}</th><td>{fmtDate(video.created_at, data.locale)}</td></tr>
        <tr><th>{t('video.meta.updated')}</th><td>{fmtDate(video.updated_at, data.locale)}</td></tr>
        <tr><th>{t('video.meta.lastCost')}</th><td>{money(latest?.cost_estimate)}</td></tr>
      </tbody>
      </table>
    </div>

    {#if data.stats}
      <div class="card">
        <h3 style="margin-bottom:8px">{t('video.usage.title')}</h3>
        <table class="kv">
        <tbody>
          <tr><th>{t('video.usage.token')}</th><td>{t('video.usage.tokensValue', { in: data.stats.tokens_in, out: data.stats.tokens_out })}</td></tr>
          <tr><th>{t('video.usage.tts')}</th><td>{t('common.characters', { n: data.stats.tts_chars })}</td></tr>
          <tr><th>{t('video.usage.images')}</th><td>{data.stats.images}</td></tr>
          <tr><th>{t('video.usage.render')}</th><td>{fmtDuration(data.stats.render_ms, data.locale)}</td></tr>
          <tr><th>{t('video.usage.cpuAvg')}</th><td>{data.stats.cpu ?? '—'}%</td></tr>
          <tr><th>{t('video.usage.peakMemory')}</th><td>{data.stats.mem_mb ?? '—'} MB</td></tr>
        </tbody>
        </table>
      </div>
    {/if}

    {#if data.song}
      <div class="card">
        <h3 style="margin-bottom:8px">{t('video.songTitle')}</h3>
        <p style="margin:0 0 6px"><b>{data.song.title}</b> — {data.song.artist}</p>
        {#if data.song.file}
          <audio controls preload="none" src="/files/{data.song.file}" style="width:100%;margin-bottom:8px"></audio>
          <p class="mute small" style="margin:0 0 8px">{t('video.songPreviewHint')}</p>
        {:else}
          <p class="mute small" style="margin:0 0 8px">{t('video.songNoFile')}</p>
        {/if}
        <table class="kv">
        <tbody>
          <tr><th>{t('video.songLength')}</th><td>{data.song.duration_s.toFixed(1)} s{data.song.song_duration_s ? ' (' + t('video.songFileLength', { seconds: data.song.song_duration_s.toFixed(1) }) + ')' : ''}</td></tr>
          <tr><th>{t('video.songBpm')}</th><td>{data.song.bpm ? data.song.bpm + ' BPM' : '—'}</td></tr>
          <tr><th>{t('video.songSync')}</th><td>{data.song.sync_beats ? t('video.songSyncOn') : t('video.songSyncOff')}</td></tr>
          {#if data.song.mood}<tr><th>{t('video.songMood')}</th><td>{t(('createMusic.mood.' + data.song.mood) as MessageKey)}</td></tr>{/if}
          {#if data.song.topic}<tr><th>{t('video.songTopic')}</th><td>{data.song.topic}</td></tr>{/if}
          {#if data.song.source_link}<tr><th>{t('styles.meta.source')}</th><td><a href={data.song.source_link} target="_blank" rel="noreferrer">{t('trending.open')}</a></td></tr>{/if}
        </tbody>
        </table>
      </div>
    {/if}

    {#if data.photos.length}
      <div class="card">
        <h3 style="margin-bottom:8px">{t('video.photosTitle')}</h3>
        <ul class="list-clean">
          {#each data.photos as photo}
            <li style="align-items:flex-start;gap:8px">
              <a href="/files/{photo.path}" target="_blank" rel="noreferrer"><img class="thumb portrait" src="/files/{photo.path}" alt={photo.caption ?? ''} loading="lazy" /></a>
              <span style="min-width:0">
                <span class="small">{photo.caption || t('video.photoNoCaption')}</span>
                <span class="mute small" style="display:block">{photo.source === 'upload' ? t('video.photoUpload') : t('video.photoLink')}</span>
              </span>
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    {#if data.sources.length}
      <div class="card">
        <h3 style="margin-bottom:8px">{t('video.sourcesTitle')}</h3>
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
        <h3 style="margin-bottom:8px">{t('video.artifactsTitle')}</h3>
        <ul class="list-clean">
          {#each data.assets as asset}
            <li><span class="dot"></span><a href="/files/{asset.path}">{asset.kind}</a><span class="mute small mono">{asset.path}</span></li>
          {/each}
        </ul>
      </div>
    {/if}

    <div class="card">
      <h3 style="margin-bottom:8px">{t('video.briefTitle')}</h3>
      <p class="mute small" style="white-space:pre-wrap;margin:0">{video.brief}</p>
    </div>

    {#if !isActive}
      <div class="card">
        <h3 style="margin-bottom:4px">{t('video.deleteTitle')}</h3>
        <p class="mute small">{t('video.deleteBody')}</p>
        <form method="POST" action="?/destroy">
          <button class="btn danger sm"><Icon name="trash-can" /> {t('video.deletePermanent')}</button>
        </form>
      </div>
    {/if}
  </aside>
</div>

<style>
  @media (max-width: 1000px) { .video-layout { grid-template-columns: 1fr !important; } }
</style>
