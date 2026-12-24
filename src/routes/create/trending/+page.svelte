<script lang="ts">
  import {
    Breadcrumb,
    BreadcrumbItem,
    Button,
    EmptyState,
    InlineNotification,
    Select,
    SelectItem,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
    Tag,
    Tile
  } from 'carbon-components-svelte';
  import { ICONS } from '#lib/icons.js';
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
      Object.entries({
        song: trend.title,
        artist: trend.author ?? '',
        duration: trend.duration_s ?? '',
        channelId: trend.channel_id ?? '',
        link: trend.link ?? ''
      }).flatMap(([key, value]) => (value === '' ? [] : [[key, String(value)]]))
    )}`;
  const plays = (value: number | null) =>
    value == null
      ? '—'
      : value >= 1_000_000
        ? `${(value / 1_000_000).toFixed(1)} jt`
        : value >= 1000
          ? `${(value / 1000).toFixed(0)} rb`
          : String(value);
  const fmt = (value: string | null) => (value ? value.slice(0, 16) : '—');
</script>

<svelte:head>
  <title>{t('trending.pageTitle')}</title>
</svelte:head>

<div class="page-head">
  <div class="titles">
    <Breadcrumb noTrailingSlash style="margin-bottom:8px">
      <BreadcrumbItem href="/videos">{t('nav.create')}</BreadcrumbItem>
      <BreadcrumbItem isCurrentPage>{t('nav.create.trending')}</BreadcrumbItem>
    </Breadcrumb>
    <h1>{t('trending.title')}</h1>
    <p class="sub">{t('trending.sub')}</p>
  </div>
  <div class="page-actions">
    <Button kind="ghost" href="/settings/trending" icon={ICONS.settings}>{t('trending.settings')}</Button>
  </div>
</div>

{#if form?.ok}<InlineNotification kind="success" lowContrast hideCloseButton title={form.ok} style="margin-bottom:16px" />{/if}
{#if form?.error}
  <InlineNotification kind="error" lowContrast hideCloseButton title={form.error} role="alert" style="margin-bottom:16px" />
{/if}

<Tile style="margin-bottom:16px">
  <form method="GET">
    <div class="field-row" style="align-items:flex-end">
      <Select id="date" name="date" labelText={t('trending.date')} selected={data.date} style="flex:0 1 200px">
        {#each data.dates as day}<SelectItem value={day} text={day} />{/each}
      </Select>
      <Select id="platform" name="platform" labelText={t('trending.platform')} selected={data.platform ?? ''} style="flex:0 1 200px">
        <SelectItem value="" text={t('trending.allPlatforms')} />
        <SelectItem value="tiktok" text="TikTok" />
        <SelectItem value="youtube" text="YouTube" />
      </Select>
      <Select
        id="channel"
        name="channel"
        labelText={t('trending.channel')}
        selected={data.channelId ? String(data.channelId) : ''}
        style="flex:0 1 260px"
      >
        <SelectItem value="" text={t('trending.allChannels')} />
        {#each data.channels as channel}<SelectItem value={String(channel.id)} text={channel.name} />{/each}
      </Select>
      <Button kind="ghost" type="submit">{t('common.apply')}</Button>
    </div>
  </form>
  <p class="mute small" style="margin:10px 0 0">
    {#if data.lastFetch}
      {t('settings.trending.last', { at: fmt(data.lastFetch.started_at), purpose: data.lastFetch.purpose, items: data.lastFetch.items })}
    {:else}
      {t('trending.emptyHint')}
    {/if}
  </p>
</Tile>

{#if data.songs.length === 0 && data.topics.length === 0}
  <Tile>
    <EmptyState titleText={t('trending.emptyTitle')} subtitleText={t('trending.emptyBody')}>
      <Button href="/settings/trending">{t('trending.settings')}</Button>
    </EmptyState>
  </Tile>
{:else}
  <section class="section" style="margin-top:0">
    <div class="section-head">
      <h2>{t('trending.songsTitle')}</h2>
      <span class="mute small">{t('trending.songsHint')}</span>
    </div>
    {#if data.songs.length === 0}
      <Tile><p class="mute" style="margin:0">{t('trending.noSongs')}</p></Tile>
    {:else}
      <TableContainer>
        <Table size="compact">
          <TableHead>
            <TableRow>
              <TableHeader>#</TableHeader>
              <TableHeader>{t('trending.song')}</TableHeader>
              <TableHeader>{t('trending.platform')}</TableHeader>
              <TableHeader>{t('trending.channel')}</TableHeader>
              <TableHeader>{t('trending.duration')}</TableHeader>
              <TableHeader />
            </TableRow>
          </TableHead>
          <TableBody>
            {#each data.songs as trend}
              <TableRow>
                <TableCell class="mono">{trend.rank ?? '—'}</TableCell>
                <TableCell>
                  <b>{trend.title}</b>
                  <div class="mute small">
                    {trend.author ?? '—'}{#if trend.link}
                      · <a href={trend.link} target="_blank" rel="noreferrer">{t('trending.open')}</a>
                    {/if}
                  </div>
                </TableCell>
                <TableCell>
                  <Tag type={trend.platform === 'youtube' ? 'red' : 'gray'} size="sm">
                    {trend.platform === 'youtube' ? 'YouTube' : 'TikTok'}
                  </Tag>
                </TableCell>
                <TableCell class="mute">{trend.channel_name ?? '—'}</TableCell>
                <TableCell class="mute nowrap">{trend.duration_s ? `${trend.duration_s} s` : '—'}</TableCell>
                <TableCell style="text-align:right;white-space:nowrap">
                  <Button kind="secondary" size="small" href={musicLink(trend)} icon={ICONS.video}>{t('trending.makeMusic')}</Button>
                </TableCell>
              </TableRow>
            {/each}
          </TableBody>
        </Table>
      </TableContainer>
    {/if}
  </section>

  <section class="section">
    <div class="section-head">
      <h2>{t('trending.topicsTitle')}</h2>
      <span class="mute small">{t('trending.topicsHint')}</span>
    </div>
    {#if data.topics.length === 0}
      <Tile><p class="mute" style="margin:0">{t('trending.noTopics')}</p></Tile>
    {:else}
      <TableContainer>
        <Table size="compact">
          <TableHead>
            <TableRow>
              <TableHeader>#</TableHeader>
              <TableHeader>{t('trending.item')}</TableHeader>
              <TableHeader>{t('trending.kind')}</TableHeader>
              <TableHeader>{t('trending.platform')}</TableHeader>
              <TableHeader>{t('trending.channel')}</TableHeader>
              <TableHeader>{t('trending.plays')}</TableHeader>
              <TableHeader />
            </TableRow>
          </TableHead>
          <TableBody>
            {#each data.topics as trend}
              <TableRow>
                <TableCell class="mono">{trend.rank ?? '—'}</TableCell>
                <TableCell>
                  <div>{trend.title}</div>
                  <div class="mute small">
                    {trend.author ? `@${trend.author}` : trend.query}{#if trend.link}
                      · <a href={trend.link} target="_blank" rel="noreferrer">{t('trending.open')}</a>
                    {/if}
                  </div>
                </TableCell>
                <TableCell><Tag type="gray" size="sm">{t(`trending.kind.${trend.kind}` as MessageKey)}</Tag></TableCell>
                <TableCell>
                  <Tag type={trend.platform === 'youtube' ? 'red' : 'gray'} size="sm">
                    {trend.platform === 'youtube' ? 'YouTube' : 'TikTok'}
                  </Tag>
                </TableCell>
                <TableCell class="mute">{trend.channel_name ?? '—'}</TableCell>
                <TableCell class="mute nowrap">{plays(trend.plays)}</TableCell>
                <TableCell style="text-align:right;white-space:nowrap">
                  {#if trend.used_at}
                    <span style="margin-right:8px"><Tag type="green" size="sm">{t('trending.used')}</Tag></span>
                  {/if}
                  <div class="row" style="justify-content:flex-end;gap:4px;flex-wrap:nowrap">
                    <form method="POST" action={action('saveTopic')} class="inline-form">
                      <input type="hidden" name="id" value={trend.id} />
                      <Button kind="ghost" size="small" type="submit" icon={ICONS.archive}>{t('trending.saveInbox')}</Button>
                    </form>
                    <form method="POST" action={action('createVideo')} class="inline-form">
                      <input type="hidden" name="id" value={trend.id} />
                      <Button kind="secondary" size="small" type="submit" icon={ICONS.video}>{t('trending.createVideo')}</Button>
                    </form>
                  </div>
                </TableCell>
              </TableRow>
            {/each}
          </TableBody>
        </Table>
      </TableContainer>
    {/if}
  </section>
{/if}
