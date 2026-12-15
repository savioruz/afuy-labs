<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import { fmtDate, truncate } from '#lib/format.js';
  import { useT } from '#lib/i18n/context.ts';
  import type { MessageKey } from '#lib/i18n/index.ts';

  let { data, form } = $props();
  const t = useT();
  const classified = $derived(form?.classified ?? null);
  const statusMeta: Record<string, { labelKey: MessageKey; tone: string }> = {
    inbox: { labelKey: 'niches.status.inbox', tone: 'gray' },
    planned: { labelKey: 'niches.status.planned', tone: 'blue' },
    used: { labelKey: 'niches.status.used', tone: 'green' },
    dropped: { labelKey: 'niches.status.dropped', tone: 'red' }
  };
</script>

<svelte:head><title>{t('niches.pageTitle')}</title></svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>{t('niches.title')}</h1>
    <p class="sub">{t('niches.sub')}</p>
  </div>
  <div class="page-actions">
    <span class="tag gray">{t('niches.countNiche', { n: data.counts.niches })}</span>
    <span class="tag blue">{t('niches.countTopic', { n: data.counts.topics })}</span>
    <span class="tag yellow">{t('niches.countInbox', { n: data.counts.inbox })}</span>
  </div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}

<div style="display:grid;grid-template-columns:300px minmax(0,1fr);gap:16px" class="niche-layout">
  <aside class="stack">
    <div class="panel">
      <div class="panel-head"><h2>{t('nav.niches')}</h2><span class="mute small">{data.counts.niches}</span></div>
      <div class="panel-body tight">
        {#if data.niches.length === 0}
          <div class="panel-body mute small">{t('niches.noNiches')}</div>
        {:else}
          <ul class="list-clean" style="padding:0 12px">
            <li style="display:block">
              <a href="/niches" class:font-bold={data.nicheId === null} style="font-size:13px">{t('niches.allTopics')}</a>
            </li>
            {#each data.niches as niche}
              <li style="display:block">
                <a href="/niches?niche={niche.id}" style="font-size:13px" class:active={data.nicheId === niche.id}>
                  {niche.name}
                </a>
                <div class="mute small">
                  {t('niches.topicCount', { n: niche.topic_count })}{#if niche.inbox_count} · {t('niches.inboxCount', { n: niche.inbox_count })}{/if}
                  {#if niche.description} · {truncate(niche.description, 60)}{/if}
                </div>
                <form method="POST" action="?/deleteNiche" class="inline-form">
                  <input type="hidden" name="id" value={niche.id} />
                  <button class="btn ghost xs" title={t('niches.deleteNicheTitle')}>{t('common.delete')}</button>
                </form>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    </div>

    <details class="panel" open={data.niches.length === 0}>
      <summary style="padding:12px 16px;cursor:pointer"><b><Icon name="add" size={16} /> {t('niches.new')}</b></summary>
      <div class="panel-body" style="border-top:1px solid var(--border)">
        <form method="POST" action="?/createNiche">
          <div class="field"><label for="niche-name">{t('niches.name')}</label><input id="niche-name" name="name" required minlength="2" maxlength="60" placeholder={t('niches.namePlaceholder')} /></div>
          <div class="field" style="margin-top:8px"><label for="niche-desc">{t('niches.description')}</label><input id="niche-desc" name="description" maxlength="300" placeholder={t('niches.descriptionPlaceholder')} /></div>
          <p style="margin-top:8px"><button class="btn sm">{t('niches.addNiche')}</button></p>
        </form>
      </div>
    </details>
  </aside>

  <div>
    <div class="panel">
      <div class="panel-head"><h2>{t('niches.newTopic')}</h2><span class="mute small">{t('niches.oneLineHint')}</span></div>
      <div class="panel-body">
        <form method="POST" action="?/addTopic">
          <div class="field-row">
            <div class="field" style="flex:3 1 320px">
              <label for="topic">{t('niches.topicLabel')}</label>
              <input id="topic" name="topic" required minlength="3" maxlength="200" placeholder={t('niches.topicPlaceholder')} />
            </div>
            <div class="field" style="flex:1 1 160px">
              <label for="nicheId">{t('videoNew.niche')}</label>
              <select id="nicheId" name="nicheId">
                <option value="">{t('videoNew.nicheAuto')}</option>
                {#each data.niches as niche}<option value={niche.id} selected={data.nicheId === niche.id}>{niche.name}</option>{/each}
              </select>
            </div>
            <button class="btn sm">{t('niches.add')}</button>
          </div>
        </form>
      </div>
    </div>

    {#if classified}
      <div class="banner ok" role="status" style="margin-top:16px">
        <Icon name="checkmark--filled" />
        <div class="banner-body">
          <b>{t('niches.classifiedTitle', { id: classified.id, niche: classified.nicheName ?? '—' })}</b>
          {#if classified.created}<span class="tag green" style="margin-left:8px">{t('niches.newNicheTag')}</span>{/if}
          <span class="mute small"> {t('niches.confidence', { pct: (classified.confidence * 100).toFixed(0), classifier: classified.classifier })}</span>
          {#if classified.reason}<div class="small">{classified.reason}</div>{/if}
          <div class="small" style="margin-top:6px"><b>{classified.title}</b> · {classified.duration} s</div>
          <p class="small" style="margin:4px 0 0">{classified.brief}</p>
          <p style="margin:8px 0 0">
            <a class="btn sm" href="/videos/new?topic={encodeURIComponent(classified.title)}&brief={encodeURIComponent(classified.brief)}&topicId={classified.id}&nicheId={classified.nicheId ?? ''}">{t('niches.fromTopic')}</a>
          </p>
        </div>
      </div>
    {/if}

    <div class="tabs" style="margin-top:16px">
      <a class="tab" class:active={!data.status} href="/niches{data.nicheId ? `?niche=${data.nicheId}` : ''}">{t('niches.tab.all')}</a>
      {#each ['inbox', 'planned', 'used', 'dropped'] as key}
        <a class="tab" class:active={data.status === key} href="/niches?status={key}{data.nicheId ? `&niche=${data.nicheId}` : ''}">{t(statusMeta[key].labelKey)}</a>
      {/each}
    </div>

    {#if data.topics.length === 0}
      <div class="empty">
        <h3>{t('niches.emptyTitle')}</h3>
        <p>{t('niches.emptyBody')}</p>
      </div>
    {:else}
      <div class="table-wrap">
        <table class="data">
          <thead><tr><th>{t('table.topic')}</th><th>{t('table.niche')}</th><th>{t('table.status')}</th><th>{t('table.confidence')}</th><th>{t('table.video')}</th><th></th></tr></thead>
          <tbody>
            {#each data.topics as topic}
              <tr>
                <td>
                  <div>{topic.topic}</div>
                  {#if topic.reason}<div class="mute small">{topic.reason}</div>{/if}
                  <div class="mute small">
                    {topic.source === 'ai' ? 'AI' : t('niches.source.manual')} · {fmtDate(topic.created_at, data.locale)}{#if topic.classifier} · {topic.classifier}{/if}
                  </div>
                </td>
                <td class="mute">{topic.niche_name ?? '—'}</td>
                <td><span class="tag {statusMeta[topic.status]?.tone ?? 'gray'}">{t(statusMeta[topic.status]?.labelKey ?? 'niches.status.inbox')}</span></td>
                <td class="mute nowrap">{topic.confidence != null ? `${(Number(topic.confidence) * 100).toFixed(0)}%` : '—'}</td>
                <td class="mute nowrap">{topic.video_count > 0 ? topic.video_count : '—'}</td>
                <td class="actions">
                  <div class="btn-row" style="justify-content:flex-end">
                    <form method="POST" action="?/classify" class="inline-form">
                      <input type="hidden" name="id" value={topic.id} />
                      <button class="btn ghost xs"><Icon name="magic-wand" size={16} /> {t('niches.classify')}</button>
                    </form>
                    <a class="btn ghost xs" href="/videos/new?topic={encodeURIComponent(topic.topic)}&topicId={topic.id}&nicheId={topic.niche_id ?? ''}">{t('niches.createVideo')}</a>
                    <form method="POST" action="?/deleteTopic" class="inline-form">
                      <input type="hidden" name="id" value={topic.id} />
                      <button class="btn danger xs">{t('common.delete')}</button>
                    </form>
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</div>

<style>
  @media (max-width: 900px) { .niche-layout { grid-template-columns: 1fr !important; } }
</style>
