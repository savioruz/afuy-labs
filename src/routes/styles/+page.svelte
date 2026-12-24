<script lang="ts">
  import {
    Button,
    EmptyState,
    InlineNotification,
    Link,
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
    TextInput,
    Tile
  } from 'carbon-components-svelte';
  import { ICONS } from '#lib/icons.js';
  import { truncate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';

  let { data, form } = $props();
  const t = useT();
</script>

<svelte:head>
  <title>{t('styles.pageTitle')}</title>
</svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>{t('styles.title')}</h1>
    <p class="sub">
      {t('styles.sub')}
      {data.library.exists ? t('styles.sourceLibrary', { commit: data.library.commit ?? '?' }) : t('styles.sourceMissing')}
    </p>
  </div>
  <div class="page-actions">
    <form method="POST" action="?/sync">
      <Button type="submit" kind="secondary" icon={ICONS.renew}>{t('styles.sync')}</Button>
    </form>
  </div>
</div>

{#if form?.ok}<InlineNotification kind="success" lowContrast hideCloseButton subtitle={form.ok} />{/if}
{#if form?.error}<InlineNotification kind="error" lowContrast hideCloseButton role="alert" subtitle={form.error} />{/if}

<Tile style="margin:16px 0">
  <form method="POST" action="?/create" class="field-row">
    <div style="flex:1 1 260px"><TextInput id="new-style-name" name="name" labelText={t('styles.custom.name')} required /></div>
    <Button type="submit">{t('styles.custom.create')}</Button>
  </form>
</Tile>
<Tile style="margin:16px 0">
  <form method="GET" class="field-row">
    <div style="flex:2 1 260px">
      <TextInput id="q" name="q" type="search" labelText={t('styles.search')} placeholder={t('styles.searchPlaceholder')} value={data.q} />
    </div>
    <div style="flex:1 1 200px">
      <Select id="category" name="category" labelText={t('styles.category')} selected={data.category}>
        <SelectItem value="" text={t('styles.allCategories')} />
        {#each data.categories as category (category)}
          <SelectItem value={category} text={category} />
        {/each}
      </Select>
    </div>
    <Button type="submit" kind="ghost">{t('styles.apply')}</Button>
    {#if data.q || data.category}<Link href="/styles" size="sm">{t('common.reset')}</Link>{/if}
  </form>
</Tile>

{#if data.styles.length === 0}
  <EmptyState
    titleText={data.total === 0 ? t('styles.emptyTitle') : t('styles.emptyFilteredTitle')}
    subtitleText={data.total === 0 ? t('styles.emptyBody') : t('styles.emptyFilteredBody')}
  >
    {#if data.total === 0}
      <form method="POST" action="?/sync"><Button type="submit">{t('styles.sync')}</Button></form>
    {/if}
  </EmptyState>
{:else}
  <TableContainer>
    <Table>
      <TableHead>
        <TableRow>
          <TableHeader>{t('table.style')}</TableHeader>
          <TableHeader>{t('table.category')}</TableHeader>
          <TableHeader>{t('table.bestFor')}</TableHeader>
          <TableHeader>{t('table.version')}</TableHeader>
          <TableHeader></TableHeader>
        </TableRow>
      </TableHead>
      <TableBody>
        {#each data.styles as style (style.id)}
          <TableRow>
            <TableCell>
              <a href="/styles/{style.id}">{style.name}</a>
              {#if style.origin === 'custom'}<Tag type="blue" size="sm">{t('styles.custom.label')}</Tag>{/if}
              {#if style.requires_image_gen}
                <Tag type="warm-gray" size="sm" title={t('styles.imageGenTitle')}>{t('styles.imageGenTag')}</Tag>
              {/if}
              <div class="mute small">
                {style.name_cn ?? style.slug}{style.film ? ` · ${t('styles.filmDemo', { film: style.film })}` : ''}
              </div>
            </TableCell>
            <TableCell class="mute">{style.category ?? '—'}</TableCell>
            <TableCell class="mute small" style="max-width:280px">{style.uses.length ? style.uses.join(' · ') : '—'}</TableCell>
            <TableCell class="nowrap">
              {#if style.active_version_no}
                <span class="mono">v{style.active_version_no}</span>
                <span class="mute small">{t('common.versionOf', { n: style.version_count })}</span>
              {:else}
                <Tag type="gray" size="sm">{t('styles.noVersion')}</Tag>
              {/if}
            </TableCell>
            <TableCell style="text-align:right;white-space:nowrap">
              <Button href="/styles/{style.id}" kind="ghost" size="small">{t('styles.open')}</Button>
            </TableCell>
          </TableRow>
        {/each}
      </TableBody>
    </Table>
  </TableContainer>
  <p class="mute small" style="margin-top:8px">
    {t('styles.summary', { shown: data.styles.length, total: data.total, attribution: truncate(t('styles.attribution'), 120) })}
  </p>
{/if}
