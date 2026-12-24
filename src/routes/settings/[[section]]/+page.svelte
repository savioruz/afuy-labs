<script lang="ts">
  import {
    Accordion,
    AccordionItem,
    Button,
    Checkbox,
    FileUploaderButton,
    InlineNotification,
    NumberInput,
    PasswordInput,
    Select,
    SelectItem,
    Tag,
    TextInput,
    Tile
  } from 'carbon-components-svelte';
  import Icon from '#lib/components/Icon.svelte';
  import { ICONS } from '#lib/icons.js';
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
  const FPS = [12, 15, 24, 25, 30, 48, 50, 60];
  let kindDraft = $state('agent');
  const providersByKind = (kind: string) => data.providers.filter((provider) => provider.kind === kind);
  const route = (task: string) => data.routes.find((item) => item.task === task);
  const bytes = (n: number) =>
    n >= 1024 ** 3
      ? `${(n / 1024 ** 3).toFixed(1)} GB`
      : n >= 1024 ** 2
        ? `${(n / 1024 ** 2).toFixed(0)} MB`
        : `${Math.round(n / 1024)} KB`;
  const test = $derived(form?.test ?? null);
</script>

<svelte:head>
  <title>{t('settings.pageTitle')}</title>
</svelte:head>

<div class="page-head">
  <div class="titles">
    <h1>{t('settings.heading', { section: current })}</h1>
    <p class="sub">{t('settings.sub')}</p>
  </div>
</div>

{#if form?.ok}<InlineNotification kind="success" lowContrast hideCloseButton title={form.ok} />{/if}
{#if form?.error}<InlineNotification kind="error" lowContrast hideCloseButton title={form.error} />{/if}

{#if section === 'providers'}
  <!-- ───────────── providers ───────────── -->
  <div>
    <div class="section-head">
      <h2>{t('settings.providers.title')}</h2>
      <span class="mute small">{t('settings.providers.sub')}</span>
    </div>

    {#if data.providers.length === 0}
      <InlineNotification kind="warning" lowContrast hideCloseButton title={t('settings.providers.empty')} />
    {:else}
      <Accordion>
        {#each data.providers as provider (provider.id)}
          <AccordionItem>
            <svelte:fragment slot="title">
              <span class="provider-title">
                <span
                  class="dot {provider.enabled
                    ? provider.credential_status === 'ok'
                      ? 'ok'
                      : provider.credential_status === 'error'
                        ? 'bad'
                        : 'warn'
                    : ''}"
                ></span>
                <b>{provider.label}</b>
                <Tag type="gray" size="sm">{t(KIND_LABELS[provider.kind] as MessageKey)}</Tag>
                <span class="mute small mono">{provider.protocol} · {provider.model}</span>
                {#if provider.last4}
                  <span class="mute small mono">
                    {t('settings.providers.keyMasked', { last4: provider.last4, status: provider.credential_status ?? '' })}
                  </span>
                {:else}
                  <Tag type="warm-gray" size="sm">{t('settings.providers.noKey')}</Tag>
                {/if}
              </span>
            </svelte:fragment>

            <form method="POST" action="?/updateProvider">
              <input type="hidden" name="id" value={provider.id} />
              <div class="form-grid">
                <TextInput
                  id="label-{provider.id}"
                  name="label"
                  labelText={t('settings.providers.label')}
                  value={provider.label}
                  required
                />
                <Select
                  id="protocol-{provider.id}"
                  name="protocol"
                  labelText={t('settings.providers.protocol')}
                  selected={provider.protocol}
                >
                  {#each protocolOptions(provider.kind) as [value, label]}
                    <SelectItem {value} text={label} />
                  {/each}
                </Select>
                <div class="full">
                  <TextInput
                    id="baseUrl-{provider.id}"
                    name="baseUrl"
                    labelText={t('settings.providers.baseUrl')}
                    value={provider.base_url}
                    required
                  />
                </div>
                <TextInput id="model-{provider.id}" name="model" labelText={t('settings.providers.model')} value={provider.model} />
                <TextInput
                  id="voice-{provider.id}"
                  name="voice"
                  labelText={t('settings.providers.voiceOptional')}
                  value={provider.voice ?? ''}
                />
                <NumberInput
                  id="priceIn-{provider.id}"
                  name="priceIn"
                  labelText={t('settings.providers.priceIn')}
                  step={0.01}
                  min={0}
                  value={provider.price_in}
                />
                <NumberInput
                  id="priceOut-{provider.id}"
                  name="priceOut"
                  labelText={t('settings.providers.priceOut')}
                  step={0.01}
                  min={0}
                  value={provider.price_out}
                />
                <NumberInput
                  id="priceUnit-{provider.id}"
                  name="priceUnit"
                  labelText={t('settings.providers.priceUnit')}
                  step={0.0001}
                  min={0}
                  value={provider.price_unit}
                />
                <div class="align-end">
                  <Checkbox
                    id="enabled-{provider.id}"
                    name="enabled"
                    labelText={t('settings.providers.active')}
                    checked={provider.enabled === 1}
                  />
                </div>
              </div>
              <div class="actions"><Button type="submit" size="small">{t('settings.providers.saveChanges')}</Button></div>
            </form>

            <hr class="rule" />

            <div class="form-grid">
              <form method="POST" action="?/saveKey">
                <input type="hidden" name="id" value={provider.id} />
                <PasswordInput
                  id="secret-{provider.id}"
                  name="secret"
                  autocomplete="off"
                  labelText={
                    provider.last4
                      ? `${t('settings.providers.apiKey')} ${t('settings.providers.keyStored', { last4: provider.last4 })}`
                      : t('settings.providers.apiKey')
                  }
                  placeholder={t('settings.providers.keyPlaceholder')}
                  helperText={t('settings.providers.keyHint')}
                  required
                />
                <div class="actions"><Button type="submit" kind="secondary" size="small">{t('settings.providers.saveKey')}</Button></div>
              </form>

              <div>
                <h4 class="label-head">{t('settings.providers.testTitle')}</h4>
                <p class="mute small hint">{t('settings.providers.testHint')}</p>
                <div class="actions">
                  <form method="POST" action="?/testProvider" class="inline-form">
                    <input type="hidden" name="id" value={provider.id} />
                    <Button
                      type="submit"
                      kind="ghost"
                      size="small"
                      icon={ICONS.plug}
                      disabled={!provider.last4 && !KEYLESS_PROTOCOLS.includes(provider.protocol)}
                    >
                      {t('settings.providers.testButton')}
                    </Button>
                  </form>
                  <form method="POST" action="?/deleteProvider" class="inline-form">
                    <input type="hidden" name="id" value={provider.id} />
                    <Button type="submit" kind="danger" size="small" icon={ICONS['trash-can']}>{t('settings.providers.delete')}</Button>
                  </form>
                </div>
                {#if test && test.id === provider.id}
                  <InlineNotification kind={test.ok ? 'success' : 'error'} lowContrast hideCloseButton role="status" title={test.detail} />
                {/if}
              </div>
            </div>
          </AccordionItem>
        {/each}
      </Accordion>
    {/if}

    <div class="block">
      <Accordion>
        <AccordionItem>
          <svelte:fragment slot="title">
            <span class="provider-title"><Icon name="add" size={16} /> <b>{t('settings.providers.add')}</b></span>
          </svelte:fragment>
          <form method="POST" action="?/addProvider">
            <div class="form-grid">
              <Select id="kind" name="kind" labelText={t('settings.providers.kind')} bind:selected={kindDraft}>
                {#each Object.entries(KIND_LABELS) as [value, label]}
                  <SelectItem {value} text={t(label as MessageKey)} />
                {/each}
              </Select>
              {#key kindDraft}
                <Select
                  id="protocol"
                  name="protocol"
                  labelText={t('settings.providers.protocol')}
                  helperText={t('settings.providers.protocolHint')}
                >
                  {#each protocolOptions(kindDraft) as [value, label]}
                    <SelectItem {value} text={label} />
                  {/each}
                </Select>
              {/key}
              <TextInput
                id="label"
                name="label"
                labelText={t('settings.providers.label')}
                placeholder={t('settings.providers.labelPlaceholder')}
                required
              />
              <TextInput
                id="model"
                name="model"
                labelText={t('settings.providers.model')}
                placeholder={t('settings.providers.modelPlaceholder')}
              />
              <div class="full">
                <TextInput
                  id="baseUrl"
                  name="baseUrl"
                  labelText={t('settings.providers.baseUrl')}
                  placeholder={t('settings.providers.baseUrlPlaceholder')}
                  required
                />
              </div>
              <TextInput
                id="voice"
                name="voice"
                labelText={t('settings.providers.voiceDefault')}
                placeholder={t('settings.providers.voicePlaceholder')}
              />
            </div>
            <div class="actions"><Button type="submit">{t('settings.providers.addButton')}</Button></div>
          </form>
        </AccordionItem>
      </Accordion>
    </div>

    <div class="block">
      <Tile>
        <div class="section-head">
          <h2>{t('settings.backup.title')}</h2>
          <span class="mute small">{t('settings.backup.outside')}</span>
        </div>
        <p class="mute small">
          {t('settings.backup.bodyPre')}<span class="mono">data/providers-backup.json</span>{t('settings.backup.bodyPost')}
        </p>
        {#if data.providerBackup}
          <p class="mute small">
            {t('settings.backup.last', {
              at: data.providerBackup.exportedAt ?? '—',
              providers: data.providerBackup.providers,
              credentials: data.providerBackup.credentials
            })}
          </p>
        {:else}
          <p class="mute small">{t('settings.backup.none')}</p>
        {/if}
        <div class="actions">
          <Button href="/settings/providers/export" kind="secondary" size="small" icon={ICONS.download}>
            {t('settings.backup.export')}
          </Button>
        </div>
        <hr class="rule" />
        <form method="POST" action="?/importProviders" enctype="multipart/form-data" class="stack">
          <FileUploaderButton
            id="providers-file"
            name="file"
            accept={['application/json', '.json']}
            kind="tertiary"
            size="small"
            labelText={t('settings.backup.importLabel')}
          />
          <Checkbox
            id="providers-replace"
            name="replace"
            labelText={t('settings.backup.replace')}
            helperText={t('settings.backup.replaceHint')}
          />
          <div><Button type="submit" kind="ghost" size="small" icon={ICONS.upload}>{t('settings.backup.importButton')}</Button></div>
        </form>
      </Tile>
    </div>
  </div>
{:else if section === 'routes'}
  <!-- ───────────── routes ───────────── -->
  <Tile>
    <div class="section-head">
      <h2>{t('settings.routes.title')}</h2>
      <span class="mute small">{t('settings.routes.sub')}</span>
    </div>
    <form method="POST" action="?/saveRoutes">
      <div class="stack">
        {#each Object.entries(KIND_LABELS) as [task, label]}
          <div class="field-row">
            <div class="grow">
              <Select
                id="primary-{task}"
                name="primary_{task}"
                labelText={t('settings.routes.primary', { label: t(label as MessageKey) })}
                selected={String(route(task)?.provider_id ?? '')}
              >
                <SelectItem value="" text={t('common.none')} />
                {#each providersByKind(task) as provider}
                  <SelectItem value={String(provider.id)} text={provider.label} />
                {/each}
              </Select>
            </div>
            <div class="grow">
              <Select
                id="fallback-{task}"
                name="fallback_{task}"
                labelText={t('settings.routes.fallback')}
                selected={String(route(task)?.fallback_provider_id ?? '')}
              >
                <SelectItem value="" text={t('common.none')} />
                {#each providersByKind(task) as provider}
                  <SelectItem value={String(provider.id)} text={provider.label} />
                {/each}
              </Select>
            </div>
          </div>
        {/each}
      </div>
      <div class="actions"><Button type="submit">{t('settings.routes.save')}</Button></div>
    </form>
  </Tile>
{:else if section === 'presets'}
  <!-- ───────────── presets ───────────── -->
  <div>
    <div class="section-head">
      <h2>{t('settings.presets.title')}</h2>
      <span class="mute small">{t('settings.presets.sub')}</span>
    </div>
    <div class="stack">
      {#each data.presets as preset (preset.id)}
        <Tile>
          <form method="POST" action="?/savePreset">
            <input type="hidden" name="id" value={preset.id} />
            <div class="field-row">
              <div class="preset-name"><b>{preset.name}</b></div>
              <div class="grow">
                <NumberInput
                  id="w-{preset.id}"
                  name="width"
                  labelText={t('settings.presets.width')}
                  value={preset.width}
                  min={256}
                  max={4096}
                  step={2}
                  required
                />
              </div>
              <div class="grow">
                <NumberInput
                  id="h-{preset.id}"
                  name="height"
                  labelText={t('settings.presets.height')}
                  value={preset.height}
                  min={256}
                  max={4096}
                  step={2}
                  required
                />
              </div>
              <div class="grow">
                <Select id="fps-{preset.id}" name="fps" labelText={t('settings.presets.fps')} selected={String(preset.fps)}>
                  {#each FPS as fps}<SelectItem value={String(fps)} text={String(fps)} />{/each}
                </Select>
              </div>
              <Button type="submit" kind="ghost" size="field">{t('settings.presets.save')}</Button>
            </div>
          </form>
        </Tile>
      {/each}
    </div>
  </div>
{:else if section === 'studio'}
  <!-- ───────────── studio ───────────── -->
  <div>
    <div class="section-head"><h2>{t('settings.studio.title')}</h2></div>
    <Tile>
      <form method="POST" action="?/saveStudio">
        <div class="form-grid">
          <Checkbox
            id="review_mode"
            name="review_mode"
            labelText={t('settings.studio.review')}
            helperText={t('settings.studio.reviewHint')}
            checked={data.settings.review_mode !== false}
          />
          <NumberInput
            id="concurrency"
            name="concurrency"
            labelText={t('settings.studio.concurrency')}
            helperText={t('settings.studio.concurrencyHint')}
            min={1}
            max={4}
            value={data.settings.concurrency}
          />
          <NumberInput
            id="render_workers"
            name="render_workers"
            labelText={t('settings.studio.renderWorkers')}
            helperText={t('settings.studio.renderWorkersHint')}
            min={1}
            max={12}
            value={data.settings.render_workers}
          />
          <NumberInput
            id="music_volume_db"
            name="music_volume_db"
            labelText={t('settings.studio.musicVolume')}
            min={-40}
            max={0}
            value={data.settings.music_volume_db}
          />
          <Select
            id="default_preset_id"
            name="default_preset_id"
            labelText={t('settings.studio.defaultPreset')}
            selected={String(data.settings.default_preset_id)}
          >
            {#each data.presets as preset}<SelectItem value={String(preset.id)} text={preset.name} />{/each}
          </Select>
          <TextInput
            id="default_language"
            name="default_language"
            labelText={t('settings.studio.defaultLanguage')}
            value={data.settings.default_language}
          />
          <Select
            id="ui_language"
            name="ui_language"
            labelText={t('settings.studio.uiLanguage')}
            helperText={t('settings.studio.uiLanguageHint')}
            selected={data.settings.ui_language}
          >
            {#each LOCALES as code}<SelectItem value={code} text={t(`locale.${code}` as MessageKey)} />{/each}
          </Select>
          <NumberInput
            id="subagents"
            name="subagents"
            labelText={t('settings.studio.subagents')}
            helperText={t('settings.studio.subagentsHint')}
            min={1}
            max={8}
            value={data.settings.subagents}
          />
          <Select
            id="captions_mode"
            name="captions_mode"
            labelText={t('settings.studio.captions')}
            helperText={t('settings.studio.captionsHint')}
            selected={data.settings.captions_mode === 'off' ? 'off' : 'burn'}
          >
            <SelectItem value="burn" text={t('settings.studio.captionsBurn')} />
            <SelectItem value="off" text={t('settings.studio.captionsOff')} />
          </Select>
          <Select
            id="music_mode"
            name="music_mode"
            labelText={t('settings.studio.musicMode')}
            helperText={t('settings.studio.musicHint')}
            selected={data.settings.music_mode === 'off' ? 'off' : 'auto'}
          >
            <SelectItem value="auto" text={t('settings.studio.musicAuto')} />
            <SelectItem value="off" text={t('settings.studio.musicOff')} />
          </Select>
          <TextInput
            id="default_tts_voice"
            name="default_tts_voice"
            labelText={t('settings.studio.defaultVoice')}
            value={data.settings.default_tts_voice ?? ''}
            placeholder={t('settings.providers.voicePlaceholder')}
          />
          <NumberInput
            id="music_max_duration"
            name="music_max_duration"
            labelText={t('settings.studio.musicMax')}
            helperText={t('settings.studio.musicMaxHint')}
            min={3}
            max={600}
            value={data.settings.music_max_duration}
            required
          />
        </div>
        <div class="actions"><Button type="submit">{t('settings.studio.save')}</Button></div>
      </form>
    </Tile>
  </div>
{:else if section === 'trending'}
  <!-- ───────────── trending ───────────── -->
  <div>
    <div class="section-head">
      <h2>{t('settings.trending.title')}</h2>
      <span class="mute small">{t('settings.trending.sub')}</span>
    </div>
    <Tile>
      <p class="small">{t('settings.trending.usage', { used: data.trendUsage, budget: data.settings.serpapi_budget })}</p>
      <p class="mute small">
        {#if data.lastTrendFetch}
          {t('settings.trending.last', {
            at: data.lastTrendFetch.started_at.slice(0, 16),
            purpose: data.lastTrendFetch.purpose,
            items: data.lastTrendFetch.items
          })}
        {:else}
          {t('settings.trending.never')}
        {/if}
      </p>
      <p class="mute small">{t('settings.trending.needProvider')}</p>
      <p class="mute small">{t('settings.trending.workerHint')}</p>
      <form method="POST" action="?/fetchTrending" class="actions">
        <Button type="submit" kind="secondary" size="small" icon={ICONS.renew}>{t('settings.trending.fetchNow')}</Button>
      </form>
    </Tile>
    <div class="block">
      <Tile>
        <form method="POST" action="?/saveTrending">
          <div class="form-grid">
            <div class="full">
              <Checkbox
                id="trending_auto"
                name="trending_auto"
                labelText={t('settings.trending.auto')}
                checked={data.settings.trending_auto}
              />
            </div>
            <NumberInput
              id="trending_hour"
              name="trending_hour"
              labelText={t('settings.trending.hour')}
              min={0}
              max={23}
              value={data.settings.trending_hour}
              required
            />
            <TextInput
              id="trending_region"
              name="trending_region"
              labelText={t('settings.trending.region')}
              maxlength={2}
              value={data.settings.trending_region}
              required
            />
            <NumberInput
              id="serpapi_budget"
              name="serpapi_budget"
              labelText={t('settings.trending.budget')}
              min={0}
              max={100000}
              value={data.settings.serpapi_budget}
              required
            />
          </div>
          <hr class="rule" />
          <h3>{t('settings.trending.keywordsTitle')}</h3>
          <p class="mute small hint">{t('settings.trending.keywordsHint')}</p>
          <div class="stack">
            {#each data.channels as channel (channel.id)}
              <div class="field-row">
                <div class="channel-name"><b>{channel.name}</b></div>
                <div class="grow">
                  <TextInput
                    id="keyword-{channel.id}"
                    name="keyword_{channel.id}"
                    labelText={t('settings.trending.keywordLabel', { name: channel.name })}
                    hideLabel
                    maxlength={100}
                    value={channel.trend_keyword ?? ''}
                    placeholder={t('settings.trending.keywordPlaceholder')}
                  />
                </div>
              </div>
            {/each}
          </div>
          <div class="actions"><Button type="submit">{t('settings.trending.save')}</Button></div>
        </form>
      </Tile>
    </div>
  </div>
{:else if section === 'runtime'}
  <!-- ───────────── runtime ───────────── -->
  <div>
    <div class="section-head">
      <h2>{t('settings.runtime.title')}</h2>
      <span class="mute small">{t('settings.runtime.sub')}</span>
    </div>
    <div class="preflight">
      {#each data.check.checks as check}
        <div class="preflight-row">
          <span><Icon name={check.ok ? 'checkmark--filled' : 'warning--filled'} size={16} /></span>
          <div>
            <b>{check.label}</b>
            <div class="detail">{check.detail}</div>
          </div>
          <Tag type={check.ok ? 'green' : 'red'} size="sm">{check.ok ? t('check.ready') : t('check.missing')}</Tag>
        </div>
      {/each}
    </div>
    <div class="block">
      <Tile>
        <table class="kv">
          <tbody>
            <tr>
              <th>{t('settings.runtime.library')}</th>
              <td class="mono">{data.library.path}</td>
            </tr>
            <tr>
              <th>{t('settings.runtime.commit')}</th>
              <td class="mono">{data.library.commit ?? '—'}</td>
            </tr>
            <tr>
              <th>Node / Python</th>
              <td class="mute small">{t('settings.runtime.nodePython')}</td>
            </tr>
          </tbody>
        </table>
      </Tile>
    </div>
    {#if !data.check.ok}
      <p class="mute small hint">
        {t('settings.runtime.fixPre')} <code>sh scripts/setup.sh</code> {t('settings.runtime.fixMid')}
        <code>sh scripts/setup.sh deps</code>{t('settings.runtime.fixPost')}
      </p>
    {/if}
  </div>
{:else if section === 'storage'}
  <!-- ───────────── storage ───────────── -->
  <div>
    <div class="section-head"><h2>{t('settings.storage.title')}</h2></div>
    <div class="form-grid">
      <Tile>
        <table class="kv">
          <tbody>
            <tr>
              <th>{t('settings.storage.data')}</th>
              <td class="mono small">{data.storage.dataDir}</td>
            </tr>
            <tr>
              <th>{t('settings.storage.database')}</th>
              <td class="mono small">{data.storage.dbPath} · {bytes(data.storage.dbBytes)}</td>
            </tr>
            <tr>
              <th>{t('settings.storage.total')}</th>
              <td>{bytes(data.storage.dataBytes)}</td>
            </tr>
            <tr>
              <th>{t('settings.storage.jobs')}</th>
              <td>{bytes(data.storage.jobsBytes)} · {t('settings.storage.jobsCount', { n: data.storage.workspaces })}</td>
            </tr>
            <tr>
              <th>{t('settings.storage.videos')}</th>
              <td>{bytes(data.storage.videosBytes)}</td>
            </tr>
            <tr>
              <th>{t('settings.storage.styles')}</th>
              <td>{bytes(data.storage.stylesBytes)}</td>
            </tr>
          </tbody>
        </table>
      </Tile>
      <Tile>
        <h3>{t('settings.storage.cleanupTitle')}</h3>
        <p class="mute small">{t('settings.storage.cleanupBody')}</p>
        <p class="mute small">{t('settings.storage.cleanupCount', { n: data.storage.finished })}</p>
        <form method="POST" action="?/cleanupJobs" class="actions">
          <Button type="submit" kind="ghost" size="small" icon={ICONS['trash-can']}>{t('settings.storage.cleanupButton')}</Button>
        </form>
        <hr class="rule" />
        <h3>{t('settings.storage.backupTitle')}</h3>
        <p class="mute small">
          {t('settings.storage.backupBodyPre')}<span class="mono">data/backups/</span>{t('settings.storage.backupBodyMid')}<span
            class="mono"
          >
            data/
          </span>{t('settings.storage.backupBodyPost')}
        </p>
        <form method="POST" action="?/backupDb" class="actions">
          <Button type="submit" kind="ghost" size="small" icon={ICONS.download}>{t('settings.storage.backupButton')}</Button>
        </form>
        {#if data.backups.length}
          <ul class="list-clean">
            {#each data.backups as backup}
              <li><span class="mono small">{backup.name}</span><span class="mute small">{Math.round(backup.bytes / 1024)} KB</span></li>
            {/each}
          </ul>
        {/if}
        <p class="mute small hint">
          {t('settings.storage.keyPre')}<span class="mono">{data.storage.dataDir}/secret.key</span>{t('settings.storage.keyPost')}
        </p>
      </Tile>
    </div>
  </div>
{/if}

<style>
  .provider-title {
    display: flex;
    gap: 10px;
    align-items: center;
    flex-wrap: wrap;
  }
  .block {
    margin-top: 16px;
  }
  .actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    align-items: center;
    margin-top: 12px;
  }
  .align-end {
    display: flex;
    align-items: flex-end;
  }
  .rule {
    border: 0;
    border-top: 1px solid var(--cds-border-subtle, #e0e0e0);
    margin: 16px 0;
  }
  .label-head {
    font-size: 12px;
    font-weight: 400;
    letter-spacing: 0.32px;
  }
  .hint {
    margin: 4px 0 8px;
  }
  .grow {
    flex: 1 1 200px;
    min-width: 0;
  }
  .preset-name {
    flex: 0 1 180px;
    padding-bottom: 12px;
  }
  .channel-name {
    flex: 0 1 220px;
  }
  .field-row {
    align-items: flex-end;
  }
  p {
    margin: 0 0 8px;
  }
  h3 {
    margin-bottom: 6px;
  }
</style>
