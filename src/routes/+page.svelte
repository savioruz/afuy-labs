<script lang="ts">
  import {
    Button,
    Tag as CarbonTag,
    EmptyState,
    InlineNotification,
    Link,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
    Tile
  } from 'carbon-components-svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Tag from '#lib/components/Tag.svelte';
  import { ICONS } from '#lib/icons.js';
  import { fmtDate, money, truncate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';

  let { data } = $props();
  const t = useT();

  const missing = $derived(data.check.checks.filter((c: { ok: boolean }) => !c.ok));
  const noRoutes = $derived(!data.routes.agent || !data.routes.tts);
</script>

<svelte:head>
  <title>{t('dashboard.pageTitle')}</title>
</svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>{t('dashboard.title')}</h1>
    <p class="sub">{t('dashboard.sub')}</p>
  </div>
  <div class="page-actions">
    <Button href="/create/topic" icon={ICONS.add}>{t('dashboard.newShort')}</Button>
    <Button href="/review" kind="secondary">{t('dashboard.reviewButton', { count: data.counts.review })}</Button>
  </div>
</div>

{#if !data.check.ok}
  <InlineNotification
    kind="warning"
    lowContrast
    hideCloseButton
    role="alert"
    title={t('dashboard.toolchainIncompleteTitle')}
    subtitle={t('dashboard.toolchainIncompleteBody')}
  >
    <div class="small" style="margin-top:4px">
      {missing.map((c: { label: string; detail: string }) => `${c.label}: ${c.detail}`).join(' · ')}
    </div>
    <p style="margin:6px 0 0"><Link href="/settings/runtime" size="sm">{t('dashboard.runtimeLink')}</Link></p>
  </InlineNotification>
{/if}

{#if noRoutes}
  <InlineNotification kind="info" lowContrast hideCloseButton title={t('dashboard.routesIncompleteTitle')}>
    <svelte:fragment slot="subtitleChildren">
      {!data.routes.agent ? `${t('provider.kind.agent')} ` : ''}{!data.routes.tts ? `${t('provider.kind.tts')} ` : ''}{t(
        'dashboard.routesNeeds'
      )}
      <Link href="/settings/providers" inline size="sm">{t('dashboard.routesConfigure')}</Link>
    </svelte:fragment>
  </InlineNotification>
{/if}

<div class="grid cols-4" style="margin-top:16px">
  <Tile>
    <div class="stat-label">{t('dashboard.stats.active')}</div>
    <div class="stat-value">{data.counts.active}</div>
    <div class="stat-hint">{t('dashboard.stats.activeHint')}</div>
  </Tile>
  <Tile>
    <div class="stat-label">{t('dashboard.stats.awaiting')}</div>
    <div class="stat-value">{data.counts.awaiting}</div>
    <div class="stat-hint">{t('dashboard.stats.awaitingHint')}</div>
  </Tile>
  <Tile>
    <div class="stat-label">{t('dashboard.stats.review')}</div>
    <div class="stat-value">{data.counts.review}</div>
    <div class="stat-hint"><Link href="/review" size="sm">{t('dashboard.stats.reviewHint')}</Link></div>
  </Tile>
  <Tile>
    <div class="stat-label">{t('dashboard.stats.approved')}</div>
    <div class="stat-value">{data.counts.approved}</div>
    <div class="stat-hint">{t('dashboard.stats.approvedHint')}</div>
  </Tile>
</div>

<section class="section">
  <div class="section-head">
    <h2>{t('dashboard.active.title')}</h2>
    <Link href="/jobs" size="sm" style="margin-left:auto">{t('dashboard.active.all')}</Link>
  </div>
  {#if data.active.length === 0}
    <EmptyState titleText={t('dashboard.active.emptyTitle')} subtitleText={t('dashboard.active.emptyBody')}>
      <Button href="/create/topic">{t('dashboard.newShort')}</Button>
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
            <TableHeader>{t('table.created')}</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {#each data.active as job}
            <TableRow>
              <TableCell class="mono"><a href="/jobs/{job.id}">#{job.id}</a></TableCell>
              <TableCell><a href="/videos/{job.video_id}">{truncate(job.title ?? '—', 60)}</a></TableCell>
              <TableCell><Tag status={job.status} /></TableCell>
              <TableCell class="mono">{job.stage ?? '—'}</TableCell>
              <TableCell class="mute nowrap">{fmtDate(job.created_at, data.locale)}</TableCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </TableContainer>
  {/if}
</section>

{#if data.failures.length}
  <section class="section">
    <div class="section-head">
      <h2>{t('dashboard.failures.title')}</h2>
      <CarbonTag type="red" size="sm">{t('dashboard.failures.attention')}</CarbonTag>
    </div>
    <TableContainer>
      <Table>
        <TableHead>
          <TableRow>
            <TableHeader>{t('table.job')}</TableHeader>
            <TableHeader>{t('table.video')}</TableHeader>
            <TableHeader>{t('table.message')}</TableHeader>
            <TableHeader>{t('table.time')}</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {#each data.failures as job}
            <TableRow>
              <TableCell class="mono"><a href="/jobs/{job.id}">#{job.id}</a></TableCell>
              <TableCell><a href="/videos/{job.video_id}">{truncate(job.title ?? '—', 40)}</a></TableCell>
              <TableCell class="mute">{truncate(job.error_safe ?? '—', 110)}</TableCell>
              <TableCell class="mute nowrap">{fmtDate(job.finished_at, data.locale)}</TableCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </TableContainer>
  </section>
{/if}

<section class="section">
  <div class="section-head">
    <h2>{t('dashboard.videos.title')}</h2>
    <Link href="/videos" size="sm" style="margin-left:auto">{t('dashboard.videos.library')}</Link>
  </div>
  {#if data.videos.length === 0}
    <EmptyState titleText={t('dashboard.videos.emptyTitle')} subtitleText={t('dashboard.videos.emptyBody')}>
      <Button href="/create/topic">{t('dashboard.videos.first')}</Button>
    </EmptyState>
  {:else}
    <TableContainer>
      <Table>
        <TableHead>
          <TableRow>
            <TableHeader>{t('table.video')}</TableHeader>
            <TableHeader>{t('table.status')}</TableHeader>
            <TableHeader>{t('table.style')}</TableHeader>
            <TableHeader>{t('table.cost')}</TableHeader>
            <TableHeader>{t('table.created')}</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {#each data.videos as video}
            <TableRow>
              <TableCell>
                <div class="row" style="gap:10px;flex-wrap:nowrap">
                  {#if video.poster_path}
                    <img class="thumb portrait" src="/files/{video.poster_path}" alt="" loading="lazy" />
                  {:else}
                    <span class="thumb portrait" aria-hidden="true" style="display:grid;place-items:center;color:#8d8d8d">
                      <Icon name="video" />
                    </span>
                  {/if}
                  <span style="min-width:0">
                    <a href="/videos/{video.id}">{truncate(video.title, 60)}</a>
                    <div class="mute small">
                      {video.width}×{video.height} · {video.fps} fps ·
                      {t('common.targetDuration', { seconds: video.settings.duration_s ?? '—' })}
                    </div>
                  </span>
                </div>
              </TableCell>
              <TableCell><Tag status={video.status} /></TableCell>
              <TableCell class="mute">{video.style_name} <span class="mono">v{video.style_version_no}</span></TableCell>
              <TableCell class="mute nowrap">{money(video.cost_estimate)}</TableCell>
              <TableCell class="mute nowrap">{fmtDate(video.created_at, data.locale)}</TableCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </TableContainer>
  {/if}
</section>

<section class="section">
  <div class="section-head">
    <h2>{t('dashboard.runtime.title')}</h2>
    <Link href="/settings/runtime" size="sm" style="margin-left:auto">{t('dashboard.runtime.detail')}</Link>
  </div>
  <div class="preflight">
    {#each data.check.checks as c}
      <div class="preflight-row">
        <span>
          {#if c.ok}<Icon name="checkmark--filled" size={16} />{:else}<Icon name="warning--filled" size={16} />{/if}
        </span>
        <div>
          <b>{c.label}</b>
          <div class="detail">{c.detail}</div>
        </div>
        <CarbonTag type={c.ok ? 'green' : 'red'} size="sm">{c.ok ? t('check.ready') : t('check.missing')}</CarbonTag>
      </div>
    {/each}
  </div>
</section>

<style>
  .stat-label {
    font-size: 12px;
    color: var(--text-2);
    letter-spacing: 0.32px;
  }
  .stat-value {
    font-size: 28px;
    line-height: 36px;
    font-weight: 300;
    margin-top: 2px;
    font-variant-numeric: tabular-nums;
  }
  .stat-hint {
    font-size: 12px;
    color: var(--text-3);
    margin-top: 2px;
  }
</style>
