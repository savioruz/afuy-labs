<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import Tag from '#lib/components/Tag.svelte';
  import { fmtDate, money, truncate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';

  let { data } = $props();
  const t = useT();

  const missing = $derived(data.check.checks.filter((c: { ok: boolean }) => !c.ok));
  const noRoutes = $derived(!data.routes.agent || !data.routes.tts);
</script>

<svelte:head><title>{t('dashboard.pageTitle')}</title></svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>{t('dashboard.title')}</h1>
    <p class="sub">{t('dashboard.sub')}</p>
  </div>
  <div class="page-actions">
    <a class="btn" href="/create/topic"><Icon name="add" /> {t('dashboard.newShort')}</a>
    <a class="btn secondary" href="/review">{t('dashboard.reviewButton', { count: data.counts.review })}</a>
  </div>
</div>

{#if !data.check.ok}
  <div class="banner warn" role="alert">
    <Icon name="warning--filled" />
    <div class="banner-body">
      <b>{t('dashboard.toolchainIncompleteTitle')}</b>
      {t('dashboard.toolchainIncompleteBody')}
      <div class="small" style="margin-top:4px">
        {missing.map((c: { label: string; detail: string }) => `${c.label}: ${c.detail}`).join(' · ')}
      </div>
      <p style="margin:6px 0 0"><a href="/settings/runtime">{t('dashboard.runtimeLink')}</a></p>
    </div>
  </div>
{/if}

{#if noRoutes}
  <div class="banner warn" role="status">
    <Icon name="information" />
    <div class="banner-body">
      <b>{t('dashboard.routesIncompleteTitle')}</b>
      {!data.routes.agent ? `${t('provider.kind.agent')} ` : ''}{!data.routes.tts ? `${t('provider.kind.tts')} ` : ''}{t('dashboard.routesNeeds')}
      <a href="/settings/providers">{t('dashboard.routesConfigure')}</a>
    </div>
  </div>
{/if}

<div class="grid cols-4" style="margin-top:16px">
  <div class="stat">
    <div class="label">{t('dashboard.stats.active')}</div>
    <div class="value">{data.counts.active}</div>
    <div class="hint">{t('dashboard.stats.activeHint')}</div>
  </div>
  <div class="stat">
    <div class="label">{t('dashboard.stats.awaiting')}</div>
    <div class="value">{data.counts.awaiting}</div>
    <div class="hint">{t('dashboard.stats.awaitingHint')}</div>
  </div>
  <div class="stat">
    <div class="label">{t('dashboard.stats.review')}</div>
    <div class="value">{data.counts.review}</div>
    <div class="hint"><a href="/review">{t('dashboard.stats.reviewHint')}</a></div>
  </div>
  <div class="stat">
    <div class="label">{t('dashboard.stats.approved')}</div>
    <div class="value">{data.counts.approved}</div>
    <div class="hint">{t('dashboard.stats.approvedHint')}</div>
  </div>
</div>

<section class="section">
  <div class="section-head">
    <h2>{t('dashboard.active.title')}</h2>
    <a class="mute small" href="/jobs">{t('dashboard.active.all')}</a>
  </div>
  {#if data.active.length === 0}
    <div class="empty">
      <h3>{t('dashboard.active.emptyTitle')}</h3>
      <p>{t('dashboard.active.emptyBody')}</p>
      <a class="btn" href="/create/topic">{t('dashboard.newShort')}</a>
    </div>
  {:else}
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>{t('table.job')}</th><th>{t('table.video')}</th><th>{t('table.status')}</th><th>{t('table.stage')}</th><th>{t('table.created')}</th></tr></thead>
        <tbody>
          {#each data.active as job}
            <tr>
              <td class="mono"><a href="/jobs/{job.id}">#{job.id}</a></td>
              <td><a href="/videos/{job.video_id}">{truncate(job.title ?? '—', 60)}</a></td>
              <td><Tag status={job.status} /></td>
              <td class="mono">{job.stage ?? '—'}</td>
              <td class="mute nowrap">{fmtDate(job.created_at, data.locale)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

{#if data.failures.length}
  <section class="section">
    <div class="section-head"><h2>{t('dashboard.failures.title')}</h2><span class="tag red">{t('dashboard.failures.attention')}</span></div>
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>{t('table.job')}</th><th>{t('table.video')}</th><th>{t('table.message')}</th><th>{t('table.time')}</th></tr></thead>
        <tbody>
          {#each data.failures as job}
            <tr>
              <td class="mono"><a href="/jobs/{job.id}">#{job.id}</a></td>
              <td><a href="/videos/{job.video_id}">{truncate(job.title ?? '—', 40)}</a></td>
              <td class="mute">{truncate(job.error_safe ?? '—', 110)}</td>
              <td class="mute nowrap">{fmtDate(job.finished_at, data.locale)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>
{/if}

<section class="section">
  <div class="section-head">
    <h2>{t('dashboard.videos.title')}</h2>
    <a class="mute small" href="/videos">{t('dashboard.videos.library')}</a>
  </div>
  {#if data.videos.length === 0}
    <div class="empty">
      <h3>{t('dashboard.videos.emptyTitle')}</h3>
      <p>{t('dashboard.videos.emptyBody')}</p>
      <a class="btn" href="/create/topic">{t('dashboard.videos.first')}</a>
    </div>
  {:else}
    <div class="table-wrap">
      <table class="data">
        <thead><tr><th>{t('table.video')}</th><th>{t('table.status')}</th><th>{t('table.style')}</th><th>{t('table.cost')}</th><th>{t('table.created')}</th></tr></thead>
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
                    <div class="mute small">{video.width}×{video.height} · {video.fps} fps · {t('common.targetDuration', { seconds: video.settings.duration_s ?? '—' })}</div>
                  </span>
                </div>
              </td>
              <td><Tag status={video.status} /></td>
              <td class="mute">{video.style_name} <span class="mono">v{video.style_version_no}</span></td>
              <td class="mute nowrap">{money(video.cost_estimate)}</td>
              <td class="mute nowrap">{fmtDate(video.created_at, data.locale)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

<section class="section">
  <div class="section-head"><h2>{t('dashboard.runtime.title')}</h2><a class="mute small" href="/settings/runtime">{t('dashboard.runtime.detail')}</a></div>
  <div class="preflight">
    {#each data.check.checks as c}
      <div class="preflight-row">
        <span>{#if c.ok}<Icon name="checkmark--filled" size={16} />{:else}<Icon name="warning--filled" size={16} />{/if}</span>
        <div><b>{c.label}</b><div class="detail">{c.detail}</div></div>
        <span class="tag {c.ok ? 'green' : 'red'}">{c.ok ? t('check.ready') : t('check.missing')}</span>
      </div>
    {/each}
  </div>
</section>
