<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import { KEYLESS_PROTOCOLS, KIND_LABELS, PROTOCOL_LABELS, protocolsFor } from '#lib/providerCatalogue.js';
  import { useT } from '#lib/i18n/context.ts';
  import { LOCALES, type MessageKey } from '#lib/i18n/index.ts';

  let { data, form } = $props();
  const t = useT();
  const section = $derived(data.section);
  const SECTIONS: { id: string; labelKey: MessageKey }[] = [
    { id: 'providers', labelKey: 'settings.section.providers' },
    { id: 'routes', labelKey: 'settings.section.routes' },
    { id: 'presets', labelKey: 'settings.section.presets' },
    { id: 'studio', labelKey: 'settings.section.studio' },
    { id: 'trending', labelKey: 'settings.section.trending' },
    { id: 'runtime', labelKey: 'settings.section.runtime' },
    { id: 'storage', labelKey: 'settings.section.storage' }
  ];

  const current = $derived(t(SECTIONS.find((item) => item.id === section)?.labelKey ?? 'settings.section.providers'));
  type ProtocolOption = [string, string];
  const protocolOptions = (kind: string): ProtocolOption[] =>
    protocolsFor(kind).map((value) => [value, t((PROTOCOL_LABELS[value] ?? value) as MessageKey)]);
  let kindDraft = $state('agent');
  const providersByKind = (kind: string) => data.providers.filter((provider) => provider.kind === kind);
  const route = (task: string) => data.routes.find((item) => item.task === task);
  const bytes = (n: number) => (n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : n >= 1024 ** 2 ? `${(n / 1024 ** 2).toFixed(0)} MB` : `${Math.round(n / 1024)} KB`);
  const test = $derived(form?.test ?? null);
</script>

<svelte:head><title>{t('settings.pageTitle')}</title></svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>{t('settings.heading', { section: current })}</h1>
    <p class="sub">{t('settings.sub')}</p>
  </div>
</div>

{#if form?.ok}<div class="banner ok" role="status"><Icon name="checkmark--filled" /><div class="banner-body">{form.ok}</div></div>{/if}
{#if form?.error}<div class="banner error" role="alert"><Icon name="warning--filled" /><div class="banner-body">{form.error}</div></div>{/if}

{#if section === 'providers'}
<!-- ───────────── providers ───────────── -->
<div>
  <div class="section-head"><h2>{t('settings.providers.title')}</h2><span class="mute small">{t('settings.providers.sub')}</span></div>

  {#if data.providers.length === 0}
    <div class="banner warn">
      <Icon name="information" />
      <div class="banner-body">{t('settings.providers.empty')}</div>
    </div>
  {:else}
    <div class="stack">
      {#each data.providers as provider}
        <details class="panel">
          <summary style="padding:12px 16px;cursor:pointer;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <span class="dot {provider.enabled ? (provider.credential_status === 'ok' ? 'ok' : provider.credential_status === 'error' ? 'bad' : 'warn') : ''}"></span>
            <b>{provider.label}</b>
            <span class="tag gray">{t(KIND_LABELS[provider.kind] as MessageKey)}</span>
            <span class="mute small mono">{provider.protocol} · {provider.model}</span>
            <span class="spacer"></span>
            {#if provider.last4}
              <span class="mute small mono">{t('settings.providers.keyMasked', { last4: provider.last4, status: provider.credential_status ?? '' })}</span>
            {:else}
              <span class="tag yellow">{t('settings.providers.noKey')}</span>
            {/if}
          </summary>
          <div class="panel-body" style="border-top:1px solid var(--border)">
            <form method="POST" action="?/updateProvider">
              <input type="hidden" name="id" value={provider.id} />
              <div class="form-grid">
                <div class="field"><label for="label-{provider.id}">{t('settings.providers.label')}</label><input id="label-{provider.id}" name="label" value={provider.label} required /></div>
                <div class="field"><label for="protocol-{provider.id}">{t('settings.providers.protocol')}</label>
                  <select id="protocol-{provider.id}" name="protocol">
                    {#each protocolOptions(provider.kind) as [value, label]}
                      <option value={value} selected={provider.protocol === value}>{label}</option>
                    {/each}
                  </select>
                </div>
                <div class="field full"><label for="baseUrl-{provider.id}">{t('settings.providers.baseUrl')}</label><input id="baseUrl-{provider.id}" name="baseUrl" value={provider.base_url} required /></div>
                <div class="field"><label for="model-{provider.id}">{t('settings.providers.model')}</label><input id="model-{provider.id}" name="model" value={provider.model} /></div>
                <div class="field"><label for="voice-{provider.id}">{t('settings.providers.voiceOptional')}</label><input id="voice-{provider.id}" name="voice" value={provider.voice ?? ''} /></div>
                <div class="field"><label for="priceIn-{provider.id}">{t('settings.providers.priceIn')}</label><input id="priceIn-{provider.id}" name="priceIn" type="number" step="0.01" min="0" value={provider.price_in} /></div>
                <div class="field"><label for="priceOut-{provider.id}">{t('settings.providers.priceOut')}</label><input id="priceOut-{provider.id}" name="priceOut" type="number" step="0.01" min="0" value={provider.price_out} /></div>
                <div class="field"><label for="priceUnit-{provider.id}">{t('settings.providers.priceUnit')}</label><input id="priceUnit-{provider.id}" name="priceUnit" type="number" step="0.0001" min="0" value={provider.price_unit} /></div>
                <div class="field" style="justify-content:flex-end">
                  <label class="check"><input type="checkbox" name="enabled" checked={provider.enabled === 1} /> <span>{t('settings.providers.active')}</span></label>
                </div>
              </div>
              <p style="margin-top:12px"><button class="btn sm">{t('settings.providers.saveChanges')}</button></p>
            </form>

            <hr class="divider" />

            <div class="form-grid">
              <form method="POST" action="?/saveKey">
                <input type="hidden" name="id" value={provider.id} />
                <div class="field">
                  <label for="secret-{provider.id}">{t('settings.providers.apiKey')} {#if provider.last4}<span class="mute">{t('settings.providers.keyStored', { last4: provider.last4 })}</span>{/if}</label>
                  <input id="secret-{provider.id}" name="secret" type="password" autocomplete="off" placeholder={t('settings.providers.keyPlaceholder')} required />
                  <span class="hint">{t('settings.providers.keyHint')}</span>
                </div>
                <p style="margin-top:8px"><button class="btn secondary sm">{t('settings.providers.saveKey')}</button></p>
              </form>

              <div>
                <span class="label">{t('settings.providers.testTitle')}</span>
                <p class="hint" style="margin:4px 0 8px">{t('settings.providers.testHint')}</p>
                <div class="btn-row">
                  <form method="POST" action="?/testProvider">
                    <input type="hidden" name="id" value={provider.id} />
                    <button class="btn ghost sm" disabled={!provider.last4 && !KEYLESS_PROTOCOLS.includes(provider.protocol)}><Icon name="plug" /> {t('settings.providers.testButton')}</button>
                  </form>
                  <form method="POST" action="?/deleteProvider">
                    <input type="hidden" name="id" value={provider.id} />
                    <button class="btn danger sm"><Icon name="trash-can" /> {t('settings.providers.delete')}</button>
                  </form>
                </div>
                {#if test && test.id === provider.id}
                  <div class="banner {test.ok ? 'ok' : 'error'}" style="margin-top:10px" role="status">
                    <Icon name={test.ok ? 'checkmark--filled' : 'warning--filled'} />
                    <div class="banner-body">{test.detail}</div>
                  </div>
                {/if}
              </div>
            </div>
          </div>
        </details>
      {/each}
    </div>
  {/if}

  <details class="panel" style="margin-top:16px">
    <summary style="padding:12px 16px;cursor:pointer"><b><Icon name="add" size={16} /> {t('settings.providers.add')}</b></summary>
    <div class="panel-body" style="border-top:1px solid var(--border)">
      <form method="POST" action="?/addProvider">
        <div class="form-grid">
          <div class="field"><label for="kind">{t('settings.providers.kind')}</label>
            <select id="kind" name="kind" bind:value={kindDraft}>
              {#each Object.entries(KIND_LABELS) as [value, label]}
                <option value={value}>{t(label as MessageKey)}</option>
              {/each}
            </select>
          </div>
          <div class="field"><label for="protocol">{t('settings.providers.protocol')}</label>
            <select id="protocol" name="protocol">
              {#each protocolOptions(kindDraft) as [value, label]}
                <option value={value}>{label}</option>
              {/each}
            </select>
            <span class="hint">{t('settings.providers.protocolHint')}</span>
          </div>
          <div class="field"><label for="label">{t('settings.providers.label')}</label><input id="label" name="label" placeholder={t('settings.providers.labelPlaceholder')} required /></div>
          <div class="field"><label for="model">{t('settings.providers.model')}</label><input id="model" name="model" placeholder={t('settings.providers.modelPlaceholder')} /></div>
          <div class="field full"><label for="baseUrl">{t('settings.providers.baseUrl')}</label><input id="baseUrl" name="baseUrl" placeholder={t('settings.providers.baseUrlPlaceholder')} required /></div>
          <div class="field"><label for="voice">{t('settings.providers.voiceDefault')}</label><input id="voice" name="voice" placeholder={t('settings.providers.voicePlaceholder')} /></div>
        </div>
        <p style="margin-top:12px"><button class="btn">{t('settings.providers.addButton')}</button></p>
      </form>
    </div>
  </details>


  </div>
  <div class="panel" style="margin-top:16px">
    <div class="panel-head"><h2>{t('settings.backup.title')}</h2><span class="mute small">{t('settings.backup.outside')}</span></div>
    <div class="panel-body">
      <p class="mute small" style="margin-top:0">
        {t('settings.backup.bodyPre')}<span class="mono">data/providers-backup.json</span>{t('settings.backup.bodyPost')}
      </p>
      {#if data.providerBackup}
        <p class="mute small">{t('settings.backup.last', { at: data.providerBackup.exportedAt ?? '—', providers: data.providerBackup.providers, credentials: data.providerBackup.credentials })}</p>
      {:else}
        <p class="mute small">{t('settings.backup.none')}</p>
      {/if}
      <div class="btn-row">
        <a class="btn secondary sm" href="/settings/providers/export"><Icon name="download" /> {t('settings.backup.export')}</a>
      </div>
      <hr class="divider" />
      <form method="POST" action="?/importProviders" enctype="multipart/form-data">
        <div class="field">
          <label for="providers-file">{t('settings.backup.importLabel')}</label>
          <input id="providers-file" name="file" type="file" accept="application/json,.json" required />
        </div>
        <label class="check" style="margin-top:8px">
          <input type="checkbox" name="replace" />
          <span>{t('settings.backup.replace')} <span class="hint">{t('settings.backup.replaceHint')}</span></span>
        </label>
        <p style="margin-top:8px"><button class="btn ghost sm"><Icon name="upload" /> {t('settings.backup.importButton')}</button></p>
      </form>
    </div>
  </div>

    {:else if section === 'routes'}
<!-- routes -->
<div>
  <div class="panel">
    <div class="panel-head"><h2>{t('settings.routes.title')}</h2><span class="mute small">{t('settings.routes.sub')}</span></div>
    <div class="panel-body">
      <form method="POST" action="?/saveRoutes">
        <div class="stack">
          {#each Object.entries(KIND_LABELS) as [task, label]}
            <div class="field-row">
              <div class="field" style="flex:1 1 200px">
                <label for="primary-{task}">{t('settings.routes.primary', { label: t(label as MessageKey) })}</label>
                <select id="primary-{task}" name="primary_{task}">
                  <option value="">{t('common.none')}</option>
                  {#each providersByKind(task) as provider}
                    <option value={provider.id} selected={route(task)?.provider_id === provider.id}>{provider.label}</option>
                  {/each}
                </select>
              </div>
              <div class="field" style="flex:1 1 200px">
                <label for="fallback-{task}">{t('settings.routes.fallback')}</label>
                <select id="fallback-{task}" name="fallback_{task}">
                  <option value="">{t('common.none')}</option>
                  {#each providersByKind(task) as provider}
                    <option value={provider.id} selected={route(task)?.fallback_provider_id === provider.id}>{provider.label}</option>
                  {/each}
                </select>
              </div>
            </div>
          {/each}
        </div>
        <p style="margin-top:12px"><button class="btn">{t('settings.routes.save')}</button></p>
      </form>
    </div>
  </div>
</div>




    {:else if section === 'presets'}
<!-- ───────────── presets ───────────── -->
<div>
  <div class="section-head"><h2>{t('settings.presets.title')}</h2><span class="mute small">{t('settings.presets.sub')}</span></div>
  <div class="stack">
    {#each data.presets as preset}
      <form method="POST" action="?/savePreset" class="card">
        <input type="hidden" name="id" value={preset.id} />
        <div class="field-row">
          <div class="field" style="flex:0 1 180px"><span class="label">{preset.name}</span></div>
          <div class="field"><label for="w-{preset.id}">{t('settings.presets.width')}</label><input id="w-{preset.id}" name="width" type="number" value={preset.width} min="256" max="4096" step="2" required /></div>
          <div class="field"><label for="h-{preset.id}">{t('settings.presets.height')}</label><input id="h-{preset.id}" name="height" type="number" value={preset.height} min="256" max="4096" step="2" required /></div>
          <div class="field"><label for="fps-{preset.id}">{t('settings.presets.fps')}</label>
            <select id="fps-{preset.id}" name="fps">
              {#each [12, 15, 24, 25, 30, 48, 50, 60] as fps}<option value={fps} selected={fps === preset.fps}>{fps}</option>{/each}
            </select>
          </div>
          <button class="btn ghost sm">{t('settings.presets.save')}</button>
        </div>
      </form>
    {/each}
  </div>
</div>


    {:else if section === 'studio'}
<!-- ───────────── studio ───────────── -->
<div>
  <div class="section-head"><h2>{t('settings.studio.title')}</h2></div>
  <form method="POST" action="?/saveStudio" class="card">
    <div class="form-grid">
      <div class="field">
        <label class="check">
          <input type="checkbox" name="review_mode" checked={data.settings.review_mode !== false} />
          <span>{t('settings.studio.review')} <span class="hint">{t('settings.studio.reviewHint')}</span></span>
        </label>
      </div>
      <div class="field">
        <label for="concurrency">{t('settings.studio.concurrency')}</label>
        <input id="concurrency" name="concurrency" type="number" min="1" max="4" value={data.settings.concurrency} />
        <span class="hint">{t('settings.studio.concurrencyHint')}</span>
      </div>
      <div class="field">
        <label for="render_workers">{t('settings.studio.renderWorkers')}</label>
        <input id="render_workers" name="render_workers" type="number" min="1" max="12" value={data.settings.render_workers} />
        <span class="hint">{t('settings.studio.renderWorkersHint')}</span>
      </div>
      <div class="field">
        <label for="music_volume_db">{t('settings.studio.musicVolume')}</label>
        <input id="music_volume_db" name="music_volume_db" type="number" min="-40" max="0" value={data.settings.music_volume_db} />
      </div>
      <div class="field">
        <label for="default_preset_id">{t('settings.studio.defaultPreset')}</label>
        <select id="default_preset_id" name="default_preset_id">
          {#each data.presets as preset}<option value={preset.id} selected={preset.id === data.settings.default_preset_id}>{preset.name}</option>{/each}
        </select>
      </div>
      <div class="field">
        <label for="default_language">{t('settings.studio.defaultLanguage')}</label>
        <input id="default_language" name="default_language" value={data.settings.default_language} />
      </div>
      <div class="field">
        <label for="ui_language">{t('settings.studio.uiLanguage')}</label>
        <select id="ui_language" name="ui_language">
          {#each LOCALES as code}<option value={code} selected={code === data.settings.ui_language}>{t(`locale.${code}` as MessageKey)}</option>{/each}
        </select>
        <span class="hint">{t('settings.studio.uiLanguageHint')}</span>
      </div>
      <div class="field">
        <label for="subagents">{t('settings.studio.subagents')}</label>
        <input id="subagents" name="subagents" type="number" min="1" max="8" value={data.settings.subagents} />
        <span class="hint">{t('settings.studio.subagentsHint')}</span>
      </div>
      <div class="field">
        <label for="captions_mode">{t('settings.studio.captions')}</label>
        <select id="captions_mode" name="captions_mode">
          <option value="burn" selected={data.settings.captions_mode !== 'off'}>{t('settings.studio.captionsBurn')}</option>
          <option value="off" selected={data.settings.captions_mode === 'off'}>{t('settings.studio.captionsOff')}</option>
        </select>
        <span class="hint">{t('settings.studio.captionsHint')}</span>
      </div>

      <div class="field">
        <label for="music_mode">{t('settings.studio.musicMode')}</label>
        <select id="music_mode" name="music_mode">
          <option value="auto" selected={data.settings.music_mode !== 'off'}>{t('settings.studio.musicAuto')}</option>
          <option value="off" selected={data.settings.music_mode === 'off'}>{t('settings.studio.musicOff')}</option>
        </select>
        <span class="hint">{t('settings.studio.musicHint')}</span>
      </div>
      <div class="field">
        <label for="default_tts_voice">{t('settings.studio.defaultVoice')}</label>
        <input id="default_tts_voice" name="default_tts_voice" value={data.settings.default_tts_voice ?? ''} placeholder={t('settings.providers.voicePlaceholder')} />
      </div>
      <div class="field">
        <label for="music_max_duration">{t('settings.studio.musicMax')}</label>
        <input id="music_max_duration" name="music_max_duration" type="number" min="3" max="600" value={data.settings.music_max_duration} required />
        <span class="hint">{t('settings.studio.musicMaxHint')}</span>
      </div>
    </div>
    <p style="margin-top:12px"><button class="btn">{t('settings.studio.save')}</button></p>
  </form>
</div>


    {:else if section === 'trending'}
<div>
  <div class="section-head"><h2>{t('settings.trending.title')}</h2><span class="mute small">{t('settings.trending.sub')}</span></div>
  <div class="card" style="margin-bottom:16px">
    <p class="small" style="margin:0 0 8px">{t('settings.trending.usage', { used: data.trendUsage, budget: data.settings.serpapi_budget })}</p>
    <p class="mute small" style="margin:0 0 8px">
      {#if data.lastTrendFetch}
        {t('settings.trending.last', { at: data.lastTrendFetch.started_at.slice(0, 16), purpose: data.lastTrendFetch.purpose, items: data.lastTrendFetch.items })}
      {:else}
        {t('settings.trending.never')}
      {/if}
    </p>
    <p class="mute small" style="margin:0 0 8px">{t('settings.trending.needProvider')}</p>
    <p class="mute small" style="margin:0 0 10px">{t('settings.trending.workerHint')}</p>
    <form method="POST" action="?/fetchTrending"><button class="btn secondary sm"><Icon name="renew" /> {t('settings.trending.fetchNow')}</button></form>
  </div>
  <form method="POST" action="?/saveTrending" class="card">
    <div class="form-grid">
      <div class="field full">
        <label class="check"><input type="checkbox" name="trending_auto" checked={data.settings.trending_auto} /> <span>{t('settings.trending.auto')}</span></label>
      </div>
      <div class="field"><label for="trending_hour">{t('settings.trending.hour')}</label><input id="trending_hour" name="trending_hour" type="number" min="0" max="23" value={data.settings.trending_hour} required /></div>
      <div class="field"><label for="trending_region">{t('settings.trending.region')}</label><input id="trending_region" name="trending_region" type="text" maxlength="2" value={data.settings.trending_region} required /></div>
      <div class="field"><label for="serpapi_budget">{t('settings.trending.budget')}</label><input id="serpapi_budget" name="serpapi_budget" type="number" min="0" max="100000" value={data.settings.serpapi_budget} required /></div>
    </div>
    <hr class="divider" />
    <h3 style="margin-bottom:4px">{t('settings.trending.keywordsTitle')}</h3>
    <p class="mute small" style="margin:0 0 10px">{t('settings.trending.keywordsHint')}</p>
    <div class="stack">
      {#each data.channels as channel}
        <div class="field-row">
          <div class="field" style="flex:0 1 220px"><span class="label">{channel.name}</span></div>
          <div class="field" style="flex:1 1 260px">
            <label for="keyword-{channel.id}" class="sr-only">{t('settings.trending.keywordLabel', { name: channel.name })}</label>
            <input id="keyword-{channel.id}" name="keyword_{channel.id}" type="text" maxlength="100" value={channel.trend_keyword ?? ''} placeholder={t('settings.trending.keywordPlaceholder')} />
          </div>
        </div>
      {/each}
    </div>
    <p style="margin-top:12px"><button class="btn">{t('settings.trending.save')}</button></p>
  </form>
</div>

    {:else if section === 'runtime'}
<!-- ───────────── runtime ───────────── -->
<div>
  <div class="section-head"><h2>{t('settings.runtime.title')}</h2><span class="mute small">{t('settings.runtime.sub')}</span></div>
  <div class="preflight">
    {#each data.check.checks as check}
      <div class="preflight-row">
        <span>{#if check.ok}<Icon name="checkmark--filled" size={16} />{:else}<Icon name="warning--filled" size={16} />{/if}</span>
        <div><b>{check.label}</b><div class="detail">{check.detail}</div></div>
        <span class="tag {check.ok ? 'green' : 'red'}">{check.ok ? t('check.ready') : t('check.missing')}</span>
      </div>
    {/each}
  </div>
  <div class="card" style="margin-top:12px">
    <table class="kv">
    <tbody>
      <tr><th>{t('settings.runtime.library')}</th><td class="mono">{data.library.path}</td></tr>
      <tr><th>{t('settings.runtime.commit')}</th><td class="mono">{data.library.commit ?? '—'}</td></tr>
      <tr><th>Node / Python</th><td class="mute small">{t('settings.runtime.nodePython')}</td></tr>
    </tbody>
    </table>
  </div>
  </div>
    {#if !data.check.ok}
      <p class="mute small" style="margin-top:10px">
        {t('settings.runtime.fixPre')} <code>sh scripts/setup.sh</code> {t('settings.runtime.fixMid')} <code>sh scripts/setup.sh deps</code>{t('settings.runtime.fixPost')}
      </p>
    {/if}




    {:else if section === 'storage'}
<!-- ───────────── storage ───────────── -->
<div>
  <div class="section-head"><h2>{t('settings.storage.title')}</h2></div>
  <div class="form-grid">
    <div class="card">
      <table class="kv">
      <tbody>
        <tr><th>{t('settings.storage.data')}</th><td class="mono small">{data.storage.dataDir}</td></tr>
        <tr><th>{t('settings.storage.database')}</th><td class="mono small">{data.storage.dbPath} · {bytes(data.storage.dbBytes)}</td></tr>
        <tr><th>{t('settings.storage.total')}</th><td>{bytes(data.storage.dataBytes)}</td></tr>
        <tr><th>{t('settings.storage.jobs')}</th><td>{bytes(data.storage.jobsBytes)} · {t('settings.storage.jobsCount', { n: data.storage.workspaces })}</td></tr>
        <tr><th>{t('settings.storage.videos')}</th><td>{bytes(data.storage.videosBytes)}</td></tr>
        <tr><th>{t('settings.storage.styles')}</th><td>{bytes(data.storage.stylesBytes)}</td></tr>
      </tbody>
      </table>
    </div>
    <div class="card">
      <h3 style="margin-bottom:6px">{t('settings.storage.cleanupTitle')}</h3>
      <p class="mute small">{t('settings.storage.cleanupBody')}</p>
      <p class="mute small">{t('settings.storage.cleanupCount', { n: data.storage.finished })}</p>
      <form method="POST" action="?/cleanupJobs"><button class="btn ghost sm"><Icon name="trash-can" /> {t('settings.storage.cleanupButton')}</button></form>
      <hr class="divider" />
      <h3 style="margin-bottom:6px">{t('settings.storage.backupTitle')}</h3>
      <p class="mute small">
        {t('settings.storage.backupBodyPre')}<span class="mono">data/backups/</span>{t('settings.storage.backupBodyMid')}<span class="mono">data/</span>{t('settings.storage.backupBodyPost')}
      </p>
      <form method="POST" action="?/backupDb"><button class="btn ghost sm"><Icon name="download" /> {t('settings.storage.backupButton')}</button></form>
      {#if data.backups.length}
        <ul class="list-clean" style="margin-top:8px">
          {#each data.backups as backup}
            <li><span class="mono small">{backup.name}</span><span class="mute small">{Math.round(backup.bytes / 1024)} KB</span></li>
          {/each}
        </ul>
      {/if}
      <p class="mute small" style="margin:10px 0 0">
        {t('settings.storage.keyPre')}<span class="mono">{data.storage.dataDir}/secret.key</span>{t('settings.storage.keyPost')}
      </p>
    </div>
  </div>
</div>

    {/if}
