<script lang="ts">
  import {
    Breadcrumb,
    BreadcrumbItem,
    Button,
    InlineNotification,
    Select,
    SelectItem,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    Tag,
    TextArea,
    TextInput,
    Tile
  } from 'carbon-components-svelte';
  import { ICONS } from '#lib/icons.js';
  import { fmtDate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';

  let { data, form } = $props();
  const t = useT();
  const style = $derived(data.style);
  const active = $derived(data.active);
</script>

<svelte:head>
  <title>{t('styles.detailTitle', { name: style.name })}</title>
</svelte:head>

<Breadcrumb noTrailingSlash style="margin-bottom:12px">
  <BreadcrumbItem href="/styles">{t('nav.styles')}</BreadcrumbItem>
  <BreadcrumbItem isCurrentPage>{style.name}</BreadcrumbItem>
</Breadcrumb>

<div class="page-head">
  <div class="titles">
    <h1>
      {style.name} {#if active}<span class="mute mono" style="font-size:13px">v{active.version_no}</span>{/if}
    </h1>
    <p class="sub">
      {style.name_cn ?? ''}{style.category ? ` · ${style.category}` : ''}{style.film
        ? ` · ${t('styles.filmDemo', { film: style.film })}`
        : ''}
    </p>
  </div>
  <div class="page-actions">
    {#if style.origin === 'custom'}<Tag type="blue">{t('styles.custom.label')}</Tag>{/if}
    <form method="POST" action="?/duplicate"><Button type="submit" kind="secondary">{t('styles.custom.duplicate')}</Button></form>
    {#if style.requires_image_gen}<Tag type="warm-gray">{t('styles.needsImageGen')}</Tag>{/if}
  </div>
</div>

{#if form?.ok}<InlineNotification kind="success" lowContrast hideCloseButton subtitle={form.ok} />{/if}
{#if form?.error}<InlineNotification kind="error" lowContrast hideCloseButton role="alert" subtitle={form.error} />{/if}
{#if data.sourceStyle}
  <p class="mute small" style="margin-top:12px">
    <a href="/styles/{data.sourceStyle.id}">
      {t('styles.custom.origin', {
        name: data.sourceStyle.name,
        version: data.versions[data.versions.length - 1]?.source_version_no ?? '?'
      })}
    </a>
  </p>
{/if}

<div style="display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:16px;margin-top:16px" class="style-layout">
  <div>
    <Tile>
      <div class="tile-head">
        <h2>STYLE.md</h2>
        {#if active}<span class="mute small mono">{active.content_ref}</span>{/if}
      </div>
      {#if data.content}
        <pre class="doc" style="max-height:560px">{data.content}</pre>
      {:else}
        <p class="mute" style="margin:0">{t('styles.noContent')}</p>
      {/if}
    </Tile>

    <Tile style="margin-top:16px">
      <div class="tile-head">
        <h2>{t('styles.history')}</h2>
        <span class="mute small">{t('common.versions', { n: data.versions.length })}</span>
      </div>
      <Table size="compact">
        <TableHead>
          <TableRow>
            <TableHeader>{t('table.version')}</TableHeader>
            <TableHeader>{t('table.note')}</TableHeader>
            <TableHeader>{t('table.time')}</TableHeader>
            <TableHeader>{t('table.source')}</TableHeader>
            <TableHeader></TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {#each data.versions as version (version.id)}
            <TableRow>
              <TableCell class="mono nowrap">
                v{version.version_no}
                {#if version.id === active?.id}<Tag type="blue" size="sm" style="margin-left:6px">{t('styles.active')}</Tag>{/if}
              </TableCell>
              <TableCell>{version.change_note || '—'}</TableCell>
              <TableCell class="mute nowrap">{fmtDate(version.created_at, data.locale)}</TableCell>
              <TableCell class="mute nowrap">
                {version.source_version_no ? t('styles.fromVersion', { version: version.source_version_no }) : '—'}
              </TableCell>
              <TableCell style="text-align:right;white-space:nowrap">
                {#if version.id !== active?.id}
                  <form method="POST" action="?/activate" class="inline-form">
                    <input type="hidden" name="versionId" value={version.id} />
                    <Button type="submit" kind="ghost" size="small">{t('styles.activate')}</Button>
                  </form>
                  <form method="POST" action="?/rollback" class="inline-form">
                    <input type="hidden" name="versionId" value={version.id} />
                    <Button type="submit" kind="ghost" size="small">{t('styles.rollback')}</Button>
                  </form>
                {/if}
              </TableCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </Tile>

    <Tile style="margin-top:16px">
      <div class="tile-head"><h2>{t('styles.compare')}</h2></div>
      <form method="GET" class="field-row">
        <div style="flex:1 1 160px">
          <Select id="a" name="a" labelText={t('styles.from')} selected={data.aId ?? undefined}>
            {#each data.versions as version (version.id)}
              <SelectItem value={version.id} text="v{version.version_no} · {version.change_note || '—'}" />
            {/each}
          </Select>
        </div>
        <div style="flex:1 1 160px">
          <Select id="b" name="b" labelText={t('styles.to')} selected={data.bId ?? undefined}>
            {#each data.versions as version (version.id)}
              <SelectItem value={version.id} text="v{version.version_no} · {version.change_note || '—'}" />
            {/each}
          </Select>
        </div>
        <Button type="submit" kind="ghost">{t('styles.diff')}</Button>
      </form>
      {#if data.diff}
        <div class="diff" style="margin-top:12px">
          {#each data.diff as row, index (index)}
            <div class="diff-row {row.type}">
              <span class="n">{row.aNo ?? ''}</span>
              <span class="n">{row.bNo ?? ''}</span>
              <span class="text">{row.text}</span>
            </div>
          {/each}
        </div>
      {:else}
        <p class="mute small" style="margin:12px 0 0">{t('styles.diffHint')}</p>
      {/if}
    </Tile>

    <Tile style="margin-top:16px">
      <div class="tile-head">
        <h2>{t('styles.saveNew')}</h2>
        <span class="mute small">{t('styles.saveNewHint')}</span>
      </div>
      <form method="POST" action="?/save">
        <TextArea
          id="content"
          name="content"
          labelText={t('styles.contentLabel')}
          value={data.content ?? ''}
          rows={14}
          spellcheck="false"
          style="font-family:var(--mono);font-size:12px"
        />
        <div style="margin-top:12px">
          <TextInput id="note" name="note" labelText={t('styles.noteLabel')} placeholder={t('styles.notePlaceholder')} required />
        </div>
        <p style="margin-top:12px"><Button type="submit" icon={ICONS.edit}>{t('styles.saveVersion')}</Button></p>
      </form>
    </Tile>

    {#if style.origin === 'custom'}
      <Tile style="margin-top:16px">
        <div class="tile-head"><h2>{t('styles.custom.metadata')}</h2></div>
        <form method="POST" action="?/metadata">
          <TextInput id="style-name" name="name" labelText={t('styles.custom.name')} value={style.name} required />
          <div style="margin-top:12px">
            <TextInput id="style-name-cn" name="name_cn" labelText={t('styles.custom.nameCn')} value={style.name_cn ?? ''} />
          </div>
          <div style="margin-top:12px">
            <TextInput id="style-category" name="category" labelText={t('styles.meta.category')} value={style.category ?? ''} />
          </div>
          <div style="margin-top:12px">
            <TextInput id="style-film" name="film" labelText={t('styles.custom.film')} value={style.film ?? ''} />
          </div>
          <div style="margin-top:12px">
            <TextInput id="style-line" name="line" labelText={t('styles.custom.line')} value={style.line ?? ''} />
          </div>
          <div style="margin-top:12px">
            <TextInput id="style-uses" name="uses" labelText={t('styles.custom.uses')} value={style.uses.join(', ')} />
          </div>
          <div style="margin-top:12px">
            <TextInput id="style-needs" name="needs" labelText={t('styles.custom.needs')} value={style.needs.join(', ')} />
          </div>
          <div style="margin-top:12px">
            <TextInput
              id="style-source"
              name="source_url"
              type="url"
              labelText={t('styles.custom.sourceUrl')}
              value={style.source_url ?? ''}
            />
          </div>
          <div style="margin-top:12px">
            <TextInput id="style-license" name="license" labelText={t('styles.custom.license')} value={style.license ?? ''} />
          </div>
          <div style="margin-top:12px">
            <TextInput
              id="style-attribution"
              name="attribution"
              labelText={t('styles.custom.attribution')}
              value={style.attribution ?? ''}
            />
          </div>
          <p style="margin-top:12px"><Button type="submit">{t('styles.custom.saveMetadata')}</Button></p>
        </form>
      </Tile>
    {/if}
  </div>

  <aside>
    {#if data.hasPoster}
      <img
        class="poster"
        src="/styles/{style.id}/poster"
        alt={t('styles.posterAlt', { name: style.name })}
        style="max-width:100%;margin-bottom:12px"
      />
    {/if}
    <Tile>
      <table class="kv">
        <tbody>
          <tr>
            <th>{t('styles.meta.slug')}</th>
            <td class="mono">{style.slug}</td>
          </tr>
          <tr>
            <th>{t('styles.meta.category')}</th>
            <td>{style.category ?? '—'}</td>
          </tr>
          <tr>
            <th>{t('styles.meta.bestFor')}</th>
            <td>{style.uses.join(', ') || '—'}</td>
          </tr>
          <tr>
            <th>{t('styles.meta.license')}</th>
            <td>{style.license ?? '—'}</td>
          </tr>
          <tr>
            <th>{t('styles.meta.attribution')}</th>
            <td>{style.attribution ?? '—'}</td>
          </tr>
          <tr>
            <th>{t('styles.meta.source')}</th>
            <td>
              {#if style.source_url && /^https?:\/\//i.test(style.source_url)}
                <a href={style.source_url} rel="noreferrer" target="_blank">{t('styles.meta.library')}</a>
              {:else}
                {style.source_url ?? '—'}
              {/if}
            </td>
          </tr>
          <tr>
            <th>{t('styles.meta.synced')}</th>
            <td>{fmtDate(style.synced_at, data.locale)}</td>
          </tr>
        </tbody>
      </table>
    </Tile>
    <p class="mute small" style="margin-top:12px">{t('styles.footnote')}</p>
  </aside>
</div>

<style>
  .tile-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .tile-head h2 {
    font-size: 16px;
  }
  @media (max-width: 900px) {
    .style-layout {
      grid-template-columns: 1fr !important;
    }
  }
</style>
