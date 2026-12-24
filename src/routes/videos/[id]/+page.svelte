<script lang="ts">
  import { onMount } from 'svelte';
  import { invalidateAll } from '$app/navigation';
  import {
    Breadcrumb,
    BreadcrumbItem,
    Button,
    EmptyState,
    InlineNotification,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
    TextArea,
    Tile
  } from 'carbon-components-svelte';
  import { Archive, CheckmarkFilled, Close, Download, Edit, Renew, TrashCan } from 'carbon-icons-svelte';
  import Tag from '#lib/components/Tag.svelte';
  import { fmtDate, fmtDuration, money, truncate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';
  import type { MessageKey } from '#lib/i18n/index.ts';

  let { data, form } = $props();
  const t = useT();
  const video = $derived(data.video);
  const latest = $derived(data.latest);
  const canPlay = $derived(
    Boolean(video.output_path) && ['ready_for_review', 'approved', 'archived', 'changes_requested'].includes(video.status)
  );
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

<svelte:head>
  <title>{video.title} · Afuy Labs</title>
</svelte:head>

<Breadcrumb noTrailingSlash>
  <BreadcrumbItem href="/videos">{t('nav.videos')}</BreadcrumbItem>
  <BreadcrumbItem isCurrentPage>{truncate(video.title, 60)}</BreadcrumbItem>
</Breadcrumb>

<div class="page-head">
  <div class="titles">
    <h1>{video.title}</h1>
    <div class="row" style="margin-top:8px">
      <Tag status={video.status} />
      <span class="mute small">
        {video.style_name} <span class="mono">v{video.style_version_no}</span> · {video.width}×{video.height} · {video.fps} fps
      </span>
    </div>
  </div>
  <div class="page-actions">
    {#if canPlay}
      <Button kind="secondary" icon={Download} href="/files/{video.output_path}" download>{t('video.download')}</Button>
    {/if}
    {#if isActive}
      <form method="POST" action="?/cancel" class="inline-form">
        <Button type="submit" kind="danger" icon={Close}>{t('video.cancel')}</Button>
      </form>
    {/if}
  </div>
</div>

{#if form?.ok}<InlineNotification kind="success" lowContrast hideCloseButton title={form.ok} />{/if}
{#if form?.error}<InlineNotification kind="error" lowContrast hideCloseButton role="alert" title={form.error} />{/if}
{#if video.error_safe}
  <InlineNotification kind="error" lowContrast hideCloseButton role="alert" title={t('video.jobFailed')} subtitle={video.error_safe} />
{/if}

{#if video.status === 'awaiting_review'}
  <InlineNotification kind="warning" lowContrast hideCloseButton title={t('video.awaitingTitle')} subtitle={t('video.awaitingBody')}>
    <span class="mute small">{t('video.awaitingJob', { id: latest?.id ?? '' })}</span>
  </InlineNotification>
{/if}

<div style="display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px;margin-top:16px" class="video-layout">
  <div>
    {#if canPlay}
      <div class="player-wrap">
        <video
          controls
          preload="metadata"
          poster={video.poster_path ? `/files/${video.poster_path}` : undefined}
          src="/files/{video.output_path}"
        >
          <track
            kind="captions"
            label={t('video.captionsTrack')}
            srclang={video.settings.language ?? 'id'}
            src={caption ? `/files/${caption.path}` : undefined}
            default
          />
        </video>
      </div>
    {:else if data.previews.length}
      <Tile>
        <div class="tile-head">
          <h2>{t('video.storyboardTitle')}</h2>
          <span class="mute small">{t('video.storyboardHint')}</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">
          {#each data.previews as preview}
            <a href={preview.url} target="_blank" rel="noreferrer">
              <img class="video-still" src={preview.url} alt={t('video.stillAlt', { file: preview.file })} loading="lazy" />
            </a>
          {/each}
        </div>
      </Tile>
    {:else}
      <EmptyState
        titleText={isActive ? t('video.runningTitle') : t('video.noOutputTitle')}
        subtitleText={isActive ? t('video.runningBody') : (video.error_safe ?? t('video.noOutputBody'))}
      />
    {/if}

    {#if video.status === 'awaiting_review'}
      <Tile class="video-tile">
        <div class="tile-head"><h2>{t('video.decisionTitle')}</h2></div>
        <form method="POST" action="?/resume"><Button type="submit" icon={CheckmarkFilled}>{t('video.approveContinue')}</Button></form>
        <form method="POST" action="?/requestChanges" class="revision">
          <TextArea id="note" name="note" labelText={t('video.requestRevision')} placeholder={t('video.notePlaceholder')} />
          <p style="margin-top:8px"><Button type="submit" kind="ghost" icon={Edit}>{t('video.sendRevision')}</Button></p>
        </form>
      </Tile>
    {/if}

    {#if video.status === 'ready_for_review'}
      <Tile class="video-tile">
        <div class="tile-head"><h2>{t('video.reviewTitle')}</h2></div>
        <div class="row" style="gap:8px">
          <form method="POST" action="?/approve"><Button type="submit" icon={CheckmarkFilled}>{t('video.approve')}</Button></form>
          <form method="POST" action="?/archive"><Button type="submit" kind="ghost" icon={Archive}>{t('video.archive')}</Button></form>
        </div>
        <form method="POST" action="?/requestChanges" class="revision">
          <TextArea id="note" name="note" labelText={t('video.requestAgainLabel')} placeholder={t('video.requestAgainPlaceholder')} />
          <p style="margin-top:8px"><Button type="submit" kind="ghost" icon={Renew}>{t('video.requestAgain')}</Button></p>
        </form>
      </Tile>
    {/if}

    {#if ['failed', 'cancelled', 'changes_requested'].includes(video.status)}
      <Tile class="video-tile">
        <div class="tile-head"><h2>{t('video.retryTitle')}</h2></div>
        <p class="mute small" style="margin:0 0 12px">{t('video.retryBody')}</p>
        <form method="POST" action="?/retry"><Button type="submit" icon={Renew}>{t('video.requeue')}</Button></form>
      </Tile>
    {/if}

    {#if audioLines.length}
      <Tile class="video-tile">
        <div class="tile-head">
          <h2>{t('video.narrationTitle')}</h2>
          <span class="mute small">
            {t('video.linesSummary', { n: audioLines.length })}{totalVoice ? ` · ${totalVoice.toFixed(1)} s` : ''}
          </span>
        </div>
        {#each audioLines as line}
          <div class="audio-line">
            <span class="t">{line.start.toFixed(1)}–{line.end.toFixed(1)}</span>
            <span>{line.text}</span>
          </div>
        {/each}
      </Tile>
    {/if}

    <div class="video-block">
      <TableContainer title={t('video.jobHistoryTitle')}>
        <Table size="short">
          <TableHead>
            <TableRow>
              <TableHeader>{t('table.job')}</TableHeader>
              <TableHeader>{t('table.status')}</TableHeader>
              <TableHeader>{t('table.stage')}</TableHeader>
              <TableHeader>{t('table.attempt')}</TableHeader>
              <TableHeader>{t('table.cost')}</TableHeader>
              <TableHeader>{t('table.created')}</TableHeader>
              <TableHeader><span class="sr-only">{t('video.continueJob')}</span></TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {#each data.jobs as job}
              <TableRow>
                <TableCell><a class="mono" href="/jobs/{job.id}">#{job.id}</a></TableCell>
                <TableCell><Tag status={job.status} /></TableCell>
                <TableCell><span class="mono">{job.stage ?? '—'}</span></TableCell>
                <TableCell><span class="mute">{job.attempt}</span></TableCell>
                <TableCell><span class="mute">{money(job.cost_estimate)}</span></TableCell>
                <TableCell><span class="mute nowrap">{fmtDate(job.created_at, data.locale)}</span></TableCell>
                <TableCell>
                  {#if ['failed', 'cancelled'].includes(job.status) && !isActive}
                    <form method="POST" action="?/retryJob">
                      <input type="hidden" name="jobId" value={job.id} />
                      <Button type="submit" kind="ghost" size="small" icon={Renew}>{t('video.continueJob')}</Button>
                    </form>
                  {/if}
                </TableCell>
              </TableRow>
            {/each}
          </TableBody>
        </Table>
      </TableContainer>
    </div>

    {#if latest && data.stages.length}
      <div class="video-block">
        <TableContainer title={t('video.jobStagesTitle', { id: latest.id })} description={money(latest.cost_estimate)}>
          <Table size="short">
            <TableHead>
              <TableRow>
                <TableHeader>{t('table.stage')}</TableHeader>
                <TableHeader>{t('table.status')}</TableHeader>
                <TableHeader>{t('table.duration')}</TableHeader>
                <TableHeader>{t('table.artifact')}</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {#each data.stages as stage}
                <TableRow>
                  <TableCell><span class="mono">{stage.name}</span></TableCell>
                  <TableCell><Tag status={stage.status} /></TableCell>
                  <TableCell><span class="mute nowrap">{fmtDuration(stage.duration_ms, data.locale)}</span></TableCell>
                  <TableCell><span class="mute mono small">{stage.artifact_ref ?? '—'}</span></TableCell>
                </TableRow>
              {/each}
            </TableBody>
          </Table>
        </TableContainer>
      </div>
    {/if}
  </div>

  <aside class="stack">
    <Tile>
      <table class="kv">
        <tbody>
          <tr>
            <th>{t('video.meta.style')}</th>
            <td><a href="/styles/{video.style_id}">{video.style_name}</a> <span class="mono">v{video.style_version_no}</span></td>
          </tr>
          <tr>
            <th>{t('video.meta.preset')}</th>
            <td>{video.preset_name ?? '—'} · {video.width}×{video.height} · {video.fps} fps</td>
          </tr>
          <tr>
            <th>{t('video.meta.targetDuration')}</th>
            <td>{video.settings.duration_s ?? '—'} s</td>
          </tr>
          <tr>
            <th>{t('video.meta.actualDuration')}</th>
            <td>{video.settings.actual_duration ? `${Number(video.settings.actual_duration).toFixed(1)} s` : '—'}</td>
          </tr>
          <tr>
            <th>{t('video.meta.music')}</th>
            <td>{video.settings.music ? t('video.meta.musicUploaded') : t('video.meta.musicStudio')}</td>
          </tr>
          <tr>
            <th>{t('video.meta.language')}</th>
            <td>{video.settings.language ?? '—'}</td>
          </tr>
          <tr>
            <th>{t('video.meta.voice')}</th>
            <td>{video.settings.voice ?? t('video.meta.voiceDefault')}</td>
          </tr>
          <tr>
            <th>{t('video.meta.photoSource')}</th>
            <td>{video.settings.photo_source === 'user' ? t('video.meta.photoUser') : t('video.meta.photoWeb')}</td>
          </tr>
          {#if video.niche_id}
            <tr>
              <th>{t('video.meta.watermark')}</th>
              <td>{video.settings.watermark === false ? t('video.meta.watermarkOff') : t('video.meta.watermarkOn')}</td>
            </tr>
          {/if}
          <tr>
            <th>{t('video.meta.reviewMode')}</th>
            <td>{video.settings.review_mode === false ? t('video.meta.reviewAuto') : t('video.meta.reviewStoryboard')}</td>
          </tr>
          <tr>
            <th>{t('video.meta.created')}</th>
            <td>{fmtDate(video.created_at, data.locale)}</td>
          </tr>
          <tr>
            <th>{t('video.meta.updated')}</th>
            <td>{fmtDate(video.updated_at, data.locale)}</td>
          </tr>
          <tr>
            <th>{t('video.meta.lastCost')}</th>
            <td>{money(latest?.cost_estimate)}</td>
          </tr>
        </tbody>
      </table>
    </Tile>

    {#if data.stats}
      <Tile>
        <h3 class="tile-title">{t('video.usage.title')}</h3>
        <table class="kv">
          <tbody>
            <tr>
              <th>{t('video.usage.token')}</th>
              <td>{t('video.usage.tokensValue', { in: data.stats.tokens_in, out: data.stats.tokens_out })}</td>
            </tr>
            <tr>
              <th>{t('video.usage.tts')}</th>
              <td>{t('common.characters', { n: data.stats.tts_chars })}</td>
            </tr>
            <tr>
              <th>{t('video.usage.images')}</th>
              <td>{data.stats.images}</td>
            </tr>
            <tr>
              <th>{t('video.usage.render')}</th>
              <td>{fmtDuration(data.stats.render_ms, data.locale)}</td>
            </tr>
            <tr>
              <th>{t('video.usage.cpuAvg')}</th>
              <td>{data.stats.cpu ?? '—'}%</td>
            </tr>
            <tr>
              <th>{t('video.usage.peakMemory')}</th>
              <td>{data.stats.mem_mb ?? '—'} MB</td>
            </tr>
          </tbody>
        </table>
      </Tile>
    {/if}

    {#if data.song}
      <Tile>
        <h3 class="tile-title">{t('video.songTitle')}</h3>
        <p style="margin:0 0 6px"><b>{data.song.title}</b> — {data.song.artist}</p>
        {#if data.song.file}
          <audio controls preload="none" src="/files/{data.song.file}" style="width:100%;margin-bottom:8px"></audio>
          <p class="mute small" style="margin:0 0 8px">{t('video.songPreviewHint')}</p>
        {:else}
          <p class="mute small" style="margin:0 0 8px">{t('video.songNoFile')}</p>
        {/if}
        <table class="kv">
          <tbody>
            <tr>
              <th>{t('video.songLength')}</th>
              <td>
                {data.song.duration_s.toFixed(1)} s{data.song.song_duration_s
                  ? ' (' + t('video.songFileLength', { seconds: data.song.song_duration_s.toFixed(1) }) + ')'
                  : ''}
              </td>
            </tr>
            <tr>
              <th>{t('video.songBpm')}</th>
              <td>{data.song.bpm ? data.song.bpm + ' BPM' : '—'}</td>
            </tr>
            <tr>
              <th>{t('video.songSync')}</th>
              <td>{data.song.sync_beats ? t('video.songSyncOn') : t('video.songSyncOff')}</td>
            </tr>
            {#if data.song.mood}
              <tr>
                <th>{t('video.songMood')}</th>
                <td>{t(('createMusic.mood.' + data.song.mood) as MessageKey)}</td>
              </tr>
            {/if}
            {#if data.song.topic}
              <tr>
                <th>{t('video.songTopic')}</th>
                <td>{data.song.topic}</td>
              </tr>
            {/if}
            {#if data.song.source_link}
              <tr>
                <th>{t('styles.meta.source')}</th>
                <td><a href={data.song.source_link} target="_blank" rel="noreferrer">{t('trending.open')}</a></td>
              </tr>
            {/if}
          </tbody>
        </table>
      </Tile>
    {/if}

    {#if data.photos.length}
      <Tile>
        <h3 class="tile-title">{t('video.photosTitle')}</h3>
        <ul class="list-clean">
          {#each data.photos as photo}
            <li style="align-items:flex-start;gap:8px">
              <a href="/files/{photo.path}" target="_blank" rel="noreferrer">
                <img class="thumb portrait" src="/files/{photo.path}" alt={photo.caption ?? ''} loading="lazy" />
              </a>
              <span style="min-width:0">
                <span class="small">{photo.caption || t('video.photoNoCaption')}</span>
                <span class="mute small" style="display:block">
                  {photo.source === 'upload' ? t('video.photoUpload') : t('video.photoLink')}
                </span>
              </span>
            </li>
          {/each}
        </ul>
      </Tile>
    {/if}

    {#if data.sources.length}
      <Tile>
        <h3 class="tile-title">{t('video.sourcesTitle')}</h3>
        <ul class="list-clean">
          {#each data.sources as source}
            <li style="display:block">
              <a href={source.url} target="_blank" rel="noreferrer">{source.title ?? source.url}</a>
              {#if source.claim}<div class="mute small">{source.claim}</div>{/if}
            </li>
          {/each}
        </ul>
      </Tile>
    {/if}

    {#if data.assets.length}
      <Tile>
        <h3 class="tile-title">{t('video.artifactsTitle')}</h3>
        <ul class="list-clean">
          {#each data.assets as asset}
            <li>
              <span class="dot"></span><a href="/files/{asset.path}">{asset.kind}</a><span class="mute small mono">{asset.path}</span>
            </li>
          {/each}
        </ul>
      </Tile>
    {/if}

    <Tile>
      <h3 class="tile-title">{t('video.briefTitle')}</h3>
      <p class="mute small" style="white-space:pre-wrap;margin:0">{video.brief}</p>
    </Tile>

    {#if !isActive}
      <Tile>
        <h3 class="tile-title" style="margin-bottom:4px">{t('video.deleteTitle')}</h3>
        <p class="mute small" style="margin:0 0 12px">{t('video.deleteBody')}</p>
        <form method="POST" action="?/destroy">
          <Button type="submit" kind="danger" size="small" icon={TrashCan}>{t('video.deletePermanent')}</Button>
        </form>
      </Tile>
    {/if}
  </aside>
</div>

<style>
  .page-head {
    margin-top: 12px;
  }
  .tile-head {
    display: flex;
    align-items: baseline;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .tile-head h2 {
    font-size: 16px;
  }
  .tile-head .mute {
    margin-left: auto;
  }
  .tile-title {
    font-size: 14px;
    margin-bottom: 8px;
  }
  .revision {
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid var(--cds-border-subtle-01, #e0e0e0);
  }
  .video-block,
  :global(.video-tile) {
    margin-top: 16px;
  }
  @media (max-width: 1000px) {
    .video-layout {
      grid-template-columns: 1fr !important;
    }
  }
</style>
