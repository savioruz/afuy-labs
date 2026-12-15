<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import { useT } from '#lib/i18n/context.ts';
  import type { MessageKey } from '#lib/i18n/index.ts';

  let { data, form } = $props();
  const t = useT();
  /** Action URL that keeps the current filters (date, platform, channel). */
  const action = (name: string) => {
    const query = new URLSearchParams();
    if (data.date) query.set('date', data.date);
    if (data.platform) query.set('platform', data.platform);
    if (data.channelId) query.set('channel', String(data.channelId));
    return `?${query.toString()}${query.toString() ? '&' : ''}/${name}`;
  };
  const musicLink = (trend: (typeof data.songs)[number]) =>
    `/create/music?${new URLSearchParams(
      Object.entries({ song: trend.title, artist: trend.author ?? '', duration: trend.duration_s ?? '', channelId: trend.channel_id ?? '', link: trend.link ?? '' }).flatMap(([key, value]) => (value === '' ? [] : [[key, String(value)]]))
    )}`;
  const plays = (value: number | null) => (value == null ? '—' : value >= 1_000_000 ? `${(value / 1_000_000).toFixed(1)} jt` : value >= 1000 ? `${(value / 1000).toFixed(0)} rb` : String(value));
  const fmt = (value: string | null) => (value ? value.slice(0, 16) : '—');
</script>

<svelte:head><title>{t('trending.pageTitle')}</title></svelte:head>

<div class="breadcrumb"><a href="/videos">{t('nav.create')}</a><span class="crumb-sep">/</span><span>{t('nav.create.trending')}</span></div>
<div class="page-head">
  <div class="titles">
    <h1>{t('trending.title')}</h1>
    <p class="sub">{t('trending.sub')}</p>
  </div>
  <div class="page-actions">
    <a class="btn ghost" href="/settings/trending"><Icon name="settings" /> {t('trending.settings')}</a>
  </div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}

<form method="GET" class="card" style="margin-bottom:16px">
  <div class="field-row">
    <div class="field">
      <label for="date">{t('trending.date')}</label>
      <select id="date" name="date">
        {#each data.dates as day}<option value={day} selected={day === data.date}>{day}</option>{/each}
      </select>
    </div>
    <div class="field">
      <label for="platform">{t('trending.platform')}</label>
      <select id="platform" name="platform">
        <option value="">{t('trending.allPlatforms')}</option>
        <option value="tiktok" selected={data.platform === 'tiktok'}>TikTok</option>
        <option value="youtube" selected={data.platform === 'youtube'}>YouTube</option>
      </select>
    </div>
    <div class="field">
      <label for="channel">{t('trending.channel')}</label>
      <select id="channel" name="channel">
        <option value="">{t('trending.allChannels')}</option>
        {#each data.channels as channel}<option value={String(channel.id)} selected={channel.id === data.channelId}>{channel.name}</option>{/each}
      </select>
    </div>
    <button class="btn ghost">{t('common.apply')}</button>
  </div>
  <p class="mute small" style="margin:10px 0 0">
    {#if data.lastFetch}
      {t('settings.trending.last', { at: fmt(data.lastFetch.started_at), purpose: data.lastFetch.purpose, items: data.lastFetch.items })}
    {:else}
      {t('trending.emptyHint')}
    {/if}
  </p>
</form>

{#if data.songs.length === 0 && data.topics.length === 0}
  <div class="empty">
    <h3>{t('trending.emptyTitle')}</h3>
    <p>{t('trending.emptyBody')}</p>
    <a class="btn" href="/settings/trending">{t('trending.settings')}</a>
  </div>
{:else}
  <section class="section" style="margin-top:0">
    <div class="section-head"><h2>{t('trending.songsTitle')}</h2><span class="mute small">{t('trending.songsHint')}</span></div>
    {#if data.songs.length === 0}
      <div class="empty" style="padding:24px"><p style="margin:0">{t('trending.noSongs')}</p></div>
    {:else}
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>#</th><th>{t('trending.song')}</th><th>{t('trending.platform')}</th><th>{t('trending.channel')}</th><th>{t('trending.duration')}</th><th></th></tr></thead>
          <tbody>
            {#each data.songs as trend}
              <tr>
                <td class="mono">{trend.rank ?? '—'}</td>
                <td>
                  <b>{trend.title}</b>
                  <div class="mute small">{trend.author ?? '—'}{#if trend.link} · <a href={trend.link} target="_blank" rel="noreferrer">{t('trending.open')}</a>{/if}</div>
                </td>
                <td><span class="tag {trend.platform === 'youtube' ? 'red' : 'gray'}">{trend.platform === 'youtube' ? 'YouTube' : 'TikTok'}</span></td>
                <td class="mute">{trend.channel_name ?? '—'}</td>
                <td class="mute nowrap">{trend.duration_s ? `${trend.duration_s} s` : '—'}</td>
                <td class="actions">
                  <a class="btn secondary xs" href={musicLink(trend)}><Icon name="video" /> {t('trending.makeMusic')}</a>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>

  <section class="section">
    <div class="section-head"><h2>{t('trending.topicsTitle')}</h2><span class="mute small">{t('trending.topicsHint')}</span></div>
    {#if data.topics.length === 0}
      <div class="empty" style="padding:24px"><p style="margin:0">{t('trending.noTopics')}</p></div>
    {:else}
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>#</th><th>{t('trending.item')}</th><th>{t('trending.kind')}</th><th>{t('trending.platform')}</th><th>{t('trending.channel')}</th><th>{t('trending.plays')}</th><th></th></tr></thead>
          <tbody>
            {#each data.topics as trend}
              <tr>
                <td class="mono">{trend.rank ?? '—'}</td>
                <td>
                  <div>{trend.title}</div>
                  <div class="mute small">{trend.author ? `@${trend.author}` : trend.query}{#if trend.link} · <a href={trend.link} target="_blank" rel="noreferrer">{t('trending.open')}</a>{/if}</div>
                </td>
                <td><span class="tag gray">{t(`trending.kind.${trend.kind}` as MessageKey)}</span></td>
                <td><span class="tag {trend.platform === 'youtube' ? 'red' : 'gray'}">{trend.platform === 'youtube' ? 'YouTube' : 'TikTok'}</span></td>
                <td class="mute">{trend.channel_name ?? '—'}</td>
                <td class="mute nowrap">{plays(trend.plays)}</td>
                <td class="actions">
                  {#if trend.used_at}<span class="tag green" style="margin-right:8px">{t('trending.used')}</span>{/if}
                  <div class="btn-row" style="justify-content:flex-end">
                    <form method="POST" action={action('saveTopic')} class="inline-form">
                      <input type="hidden" name="id" value={trend.id} />
                      <button class="btn ghost xs"><Icon name="archive" /> {t('trending.saveInbox')}</button>
                    </form>
                    <form method="POST" action={action('createVideo')} class="inline-form">
                      <input type="hidden" name="id" value={trend.id} />
                      <button class="btn secondary xs"><Icon name="video" /> {t('trending.createVideo')}</button>
                    </form>
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>
{/if}
