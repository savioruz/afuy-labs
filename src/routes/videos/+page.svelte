<script lang="ts">
  import {
    Button,
    EmptyState,
    Link,
    Tab,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableHeader,
    TableRow,
    Tabs,
    TextInput,
    Tile
  } from 'carbon-components-svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Tag from '#lib/components/Tag.svelte';
  import { ICONS } from '#lib/icons.js';
  import { fmtDate, money, truncate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';
  import type { MessageKey } from '#lib/i18n/index.ts';

  let { data } = $props();
  const t = useT();

  const tabs: [string, MessageKey][] = [
    ['all', 'videos.tab.all'],
    ['queued', 'status.queued'],
    ['running', 'status.running'],
    ['awaiting_review', 'videos.tab.awaiting'],
    ['ready_for_review', 'status.ready_for_review'],
    ['approved', 'status.approved'],
    ['failed', 'status.failed']
  ];
</script>

<svelte:head>
  <title>{t('videos.pageTitle')}</title>
</svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>{t('videos.title')}</h1>
    <p class="sub">{t('videos.sub')}</p>
  </div>
  <div class="page-actions"><Button href="/create/topic" icon={ICONS.add}>{t('dashboard.newShort')}</Button></div>
</div>

<Tabs navigation aria-label={t('nav.videos')} selectedId="videos-tab-{data.status}">
  {#each tabs as [key, labelKey] (key)}
    <Tab id="videos-tab-{key}" href="/videos{key === 'all' ? '' : `?status=${key}`}">
      {t(labelKey)}{#if data.counts[key] ?? (key === 'all' ? data.total : 0)}
        <span class="mute">({key === 'all' ? data.total : data.counts[key]})</span>
      {/if}
    </Tab>
  {/each}
</Tabs>

<Tile style="margin:16px 0">
  <form method="GET" class="field-row">
    <input type="hidden" name="status" value={data.status} />
    <div style="flex:1 1 260px">
      <TextInput
        id="q"
        name="q"
        type="search"
        labelText={t('videos.searchLabel')}
        value={data.q}
        placeholder={t('videos.searchPlaceholder')}
      />
    </div>
    <Button type="submit" kind="ghost">{t('common.search')}</Button>
    {#if data.q}<Link href="/videos?status={data.status}" size="sm">{t('common.reset')}</Link>{/if}
  </form>
</Tile>

{#if data.videos.length === 0}
  <EmptyState
    titleText={data.total === 0 ? t('videos.emptyTitle') : t('videos.emptyFilteredTitle')}
    subtitleText={data.total === 0 ? t('videos.emptyBody') : t('videos.emptyFilteredBody')}
  >
    {#if data.total === 0}<Button href="/create/topic">{t('videos.first')}</Button>{/if}
  </EmptyState>
{:else}
  <TableContainer>
    <Table>
      <TableHead>
        <TableRow>
          <TableHeader>{t('table.video')}</TableHeader>
          <TableHeader>{t('table.status')}</TableHeader>
          <TableHeader>{t('table.style')}</TableHeader>
          <TableHeader>{t('table.format')}</TableHeader>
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
                  <a href="/videos/{video.id}">{truncate(video.title, 64)}</a>
                  <div class="mute small">{truncate(video.brief, 80)}</div>
                </span>
              </div>
            </TableCell>
            <TableCell><Tag status={video.status} /></TableCell>
            <TableCell class="mute">
              {video.style_name}
              <div class="mono small">v{video.style_version_no}</div>
            </TableCell>
            <TableCell class="mute nowrap">
              {video.width}×{video.height}
              <div class="small">{video.fps} fps · {video.settings.duration_s ?? '—'} s</div>
            </TableCell>
            <TableCell class="nowrap">{money(video.cost_estimate)}</TableCell>
            <TableCell class="mute nowrap">{fmtDate(video.created_at, data.locale)}</TableCell>
          </TableRow>
        {/each}
      </TableBody>
    </Table>
  </TableContainer>
{/if}
