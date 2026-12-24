<script lang="ts">
  import { untrack } from 'svelte';
  import {
    Breadcrumb,
    BreadcrumbItem,
    Button,
    InlineNotification,
    Select,
    SelectItem,
    TextArea,
    TextInput,
    Tile
  } from 'carbon-components-svelte';
  import { useT } from '#lib/i18n/context.ts';

  let { data, form } = $props();
  const t = useT();
  const expressions = [
    ['idle', 'characters.idle'],
    ['shocked', 'characters.shocked'],
    ['confused', 'characters.confused'],
    ['smug', 'characters.smug'],
    ['explaining', 'characters.explaining'],
    ['talking', 'characters.talking']
  ] as const;
  const rigParts = [
    ['torso', 'characters.rigTorso', 0.35, 0.3, 0.3, 0.32, 0.5, 0.5],
    ['head', 'characters.rigHead', 0.39, 0.08, 0.22, 0.23, 0.5, 0.9],
    ['upperArmLeft', 'characters.rigUpperArmLeft', 0.23, 0.31, 0.13, 0.2, 0.85, 0.1],
    ['lowerArmLeft', 'characters.rigLowerArmLeft', 0.2, 0.49, 0.1, 0.2, 0.5, 0.1],
    ['upperArmRight', 'characters.rigUpperArmRight', 0.64, 0.31, 0.13, 0.2, 0.15, 0.1],
    ['lowerArmRight', 'characters.rigLowerArmRight', 0.7, 0.49, 0.1, 0.2, 0.5, 0.1],
    ['upperLegLeft', 'characters.rigUpperLegLeft', 0.36, 0.6, 0.12, 0.19, 0.5, 0.1],
    ['lowerLegLeft', 'characters.rigLowerLegLeft', 0.36, 0.78, 0.12, 0.2, 0.5, 0.1],
    ['upperLegRight', 'characters.rigUpperLegRight', 0.52, 0.6, 0.12, 0.19, 0.5, 0.1],
    ['lowerLegRight', 'characters.rigLowerLegRight', 0.52, 0.78, 0.12, 0.2, 0.5, 0.1]
  ] as const;
  const rigFields = [
    ['x', 'characters.rigX'],
    ['y', 'characters.rigY'],
    ['width', 'characters.rigWidth'],
    ['height', 'characters.rigHeight'],
    ['pivotX', 'characters.rigPivotX'],
    ['pivotY', 'characters.rigPivotY']
  ] as const;
  let rigPreviews = $state<Record<string, string>>({});

  function previewRigPart(event: Event, part: string) {
    if (rigPreviews[part]) URL.revokeObjectURL(rigPreviews[part]);
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (file) rigPreviews[part] = URL.createObjectURL(file);
    else delete rigPreviews[part];
  }
  $effect(() => {
    if (renderType !== 'rig') return;
    return () => {
      for (const url of Object.values(rigPreviews)) URL.revokeObjectURL(url);
      rigPreviews = {};
    };
  });
  const character = $derived(data.character);
  const values = $derived(form?.values);
  let rigCoordinates = $state(
    untrack(() =>
      Object.fromEntries(
        rigParts.map(([part, , ...defaults]) => [
          part,
          Object.fromEntries(
            rigFields.map(([field], index) => [
              field,
              Number(
                values?.rig?.[part]?.[field] ||
                  ((character?.render_type === 'rig' ? character.rig?.parts[part]?.[field] : undefined) ?? defaults[index])
              )
            ])
          )
        ])
      )
    )
  );
  let rigDrag: {
    part: string;
    pivot: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null = null;

  function startRigDrag(event: PointerEvent, part: string, pivot: boolean) {
    if (event.button !== 0 || rigDrag) return;
    const target = event.currentTarget as HTMLButtonElement;
    const preview = target.closest('.rig-preview') as HTMLElement;
    const bounds = preview.getBoundingClientRect();
    const coordinates = rigCoordinates[part];
    const width = bounds.width * (pivot ? coordinates.width : 1);
    const height = bounds.height * (pivot ? coordinates.height : 1);
    if (!width || !height) return;
    rigDrag = {
      part,
      pivot,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: pivot ? coordinates.pivotX : coordinates.x,
      y: pivot ? coordinates.pivotY : coordinates.y,
      width,
      height
    };
    target.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function moveRigDrag(event: PointerEvent) {
    if (!rigDrag || rigDrag.pointerId !== event.pointerId) return;
    const x = Math.round(Math.max(0, Math.min(1, rigDrag.x + (event.clientX - rigDrag.startX) / rigDrag.width)) * 100) / 100;
    const y = Math.round(Math.max(0, Math.min(1, rigDrag.y + (event.clientY - rigDrag.startY) / rigDrag.height)) * 100) / 100;
    if (rigDrag.pivot) {
      rigCoordinates[rigDrag.part].pivotX = x;
      rigCoordinates[rigDrag.part].pivotY = y;
    } else {
      rigCoordinates[rigDrag.part].x = x;
      rigCoordinates[rigDrag.part].y = y;
    }
  }

  function endRigDrag(event: PointerEvent) {
    if (rigDrag?.pointerId === event.pointerId) rigDrag = null;
  }
  let removedRigParts = $state<Record<string, boolean>>({});
  let renderType = $state(untrack(() => values?.render_type ?? character?.render_type ?? 'sprite'));
  let name = $state(untrack(() => values?.name ?? character?.name ?? ''));
  let description = $state(untrack(() => values?.description ?? character?.description ?? ''));
  let visualRules = $state(untrack(() => values?.visual_rules ?? character?.visual_rules ?? ''));
  let referenceInput: HTMLInputElement;
  let referencePreview = $state<string | null>(null);
  let prompt = $state('');
  let busy = $state(false);
  let generationError = $state('');

  function previewReference() {
    if (referencePreview) URL.revokeObjectURL(referencePreview);
    referencePreview = referenceInput.files?.[0] ? URL.createObjectURL(referenceInput.files[0]) : null;
  }

  async function generateReference() {
    busy = true;
    generationError = '';
    try {
      const body = new FormData();
      body.set('name', name);
      body.set('description', description);
      body.set('visual_rules', visualRules);
      body.set('prompt', prompt);
      const response = await fetch('/characters/generate', { method: 'POST', body });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || t('characters.generationFailed'));
      }
      const blob = await response.blob();
      const files = new DataTransfer();
      files.items.add(new File([blob], 'reference', { type: blob.type }));
      referenceInput.files = files.files;
      previewReference();
    } catch (err) {
      generationError = err instanceof Error ? err.message : t('characters.generationFailed');
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head>
  <title>{character ? t('characters.edit') : t('characters.new')}</title>
</svelte:head>
<Breadcrumb noTrailingSlash style="margin-bottom:12px">
  <BreadcrumbItem href="/characters">{t('characters.title')}</BreadcrumbItem>
  <BreadcrumbItem isCurrentPage>{character?.name ?? t('characters.new')}</BreadcrumbItem>
</Breadcrumb>
<div class="page-head">
  <div class="titles">
    <h1>{character ? t('characters.edit') : t('characters.new')}</h1>
    {#if character}<p class="sub">{t('characters.version', { version: character.version_no })}</p>{/if}
  </div>
</div>
{#if form?.error}<InlineNotification kind="error" lowContrast hideCloseButton role="alert" subtitle={form.error} />{/if}

<Tile style="margin-top:16px">
  <form method="POST" action="?/save" enctype="multipart/form-data">
    <div class="fields">
      <TextInput id="name" name="name" labelText={t('characters.name')} bind:value={name} required maxlength={120} />
      <TextArea
        id="description"
        name="description"
        labelText={t('characters.description')}
        bind:value={description}
        rows={4}
        maxlength={4000}
      />
      <TextArea
        id="visual_rules"
        name="visual_rules"
        labelText={t('characters.rules')}
        bind:value={visualRules}
        rows={5}
        maxlength={12000}
      />
      <Select id="render_type" name="render_type" labelText={t('characters.render')} bind:selected={renderType}>
        <SelectItem value="sprite" text={t('characters.sprite')} />
        <SelectItem value="code" text={t('characters.code')} />
        <SelectItem value="rig" text={t('characters.rig')} />
      </Select>
      {#if renderType === 'code'}
        <Select
          id="component_key"
          name="component_key"
          labelText={t('characters.component')}
          selected={values?.component_key || character?.component_key || 'bang-jo'}
        >
          <SelectItem value="bang-jo" text="Bang Jo" />
        </Select>
        <p class="mute small">{t('characters.codeLimit')}</p>
      {/if}

      <section aria-labelledby="reference-heading">
        <h2 id="reference-heading">{t('characters.reference')}</h2>
        <p class="mute small">{t('characters.referenceHint')}</p>
        {#if referencePreview || character?.reference_image}
          <img class="preview" src={referencePreview ?? `/files/${character.reference_image}`} alt={t('characters.preview')} />
        {/if}
        <label class="bx--label" for="reference_image">{t('characters.reference')}</label>
        <input
          id="reference_image"
          name="reference_image"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          bind:this={referenceInput}
          onchange={previewReference}
        />
        {#if character?.reference_image}
          <label class="remove"><input type="checkbox" name="remove_reference" /> {t('characters.removeReference')}</label>
        {/if}
        <div class="generate">
          <TextArea id="prompt" labelText={t('characters.prompt')} bind:value={prompt} rows={3} />
          <Button kind="secondary" type="button" disabled={busy || !name.trim()} on:click={generateReference}>
            {busy ? t('characters.generating') : t('characters.generate')}
          </Button>
          {#if generationError}<InlineNotification kind="error" lowContrast hideCloseButton role="alert" subtitle={generationError} />{/if}
        </div>
      </section>

      {#if renderType === 'rig'}
        <section aria-labelledby="rig-heading">
          <h2 id="rig-heading">{t('characters.rigParts')}</h2>
          <p class="mute small">{t('characters.rigHint')}</p>
          <div class="rig-layout">
            <div class="rig-preview-panel">
              <div class="rig-preview" aria-label={t('characters.rigPreview')} role="group">
                {#each rigParts as [part, label] (part)}
                  {@const image =
                    rigPreviews[part] ??
                    (!removedRigParts[part] && character?.render_type === 'rig' && character.rig?.parts[part]?.image
                      ? `/files/${character.rig.parts[part].image}`
                      : null)}
                  {@const coordinates = rigCoordinates[part]}
                  {#if image}
                    <button
                      type="button"
                      class="rig-preview-part"
                      aria-label={t(label)}
                      style:left="{coordinates.x * 100}%"
                      style:top="{coordinates.y * 100}%"
                      style:width="{coordinates.width * 100}%"
                      style:height="{coordinates.height * 100}%"
                      onpointerdown={(event) => startRigDrag(event, part, false)}
                      onpointermove={moveRigDrag}
                      onpointerup={endRigDrag}
                      onpointercancel={endRigDrag}
                      onlostpointercapture={endRigDrag}
                      onclick={(event) => {
                        if (event.detail === 0) document.getElementById(`rig_${part}_x`)?.focus();
                      }}
                    >
                      <img src={image} alt="" draggable="false" />
                    </button>
                  {/if}
                {/each}
                {#each rigParts as [part, label] (part)}
                  {@const image =
                    rigPreviews[part] ??
                    (!removedRigParts[part] && character?.render_type === 'rig' && character.rig?.parts[part]?.image
                      ? `/files/${character.rig.parts[part].image}`
                      : null)}
                  {@const coordinates = rigCoordinates[part]}
                  {#if image}
                    <button
                      type="button"
                      class="rig-pivot"
                      aria-label="{t('characters.rigJoint')}: {t(label)}"
                      title="{t('characters.rigJoint')}: {t(label)}"
                      style:left="{(coordinates.x + coordinates.width * coordinates.pivotX) * 100}%"
                      style:top="{(coordinates.y + coordinates.height * coordinates.pivotY) * 100}%"
                      onpointerdown={(event) => startRigDrag(event, part, true)}
                      onpointermove={moveRigDrag}
                      onpointerup={endRigDrag}
                      onpointercancel={endRigDrag}
                      onlostpointercapture={endRigDrag}
                      onclick={(event) => {
                        if (event.detail === 0) document.getElementById(`rig_${part}_pivotX`)?.focus();
                      }}
                    ></button>
                  {/if}
                {/each}
              </div>
              <p class="mute small">{t('characters.rigPreviewHint')}</p>
            </div>
            <div class="rig-parts">
              {#each rigParts as [part, label] (part)}
                {@const existingPart = character?.render_type === 'rig' ? character.rig?.parts[part] : undefined}
                <fieldset class="rig-part">
                  <legend>{t(label)}{part === 'torso' || part === 'head' ? ' *' : ''}</legend>
                  {#if rigPreviews[part] || existingPart?.image}
                    <img class="sprite" src={rigPreviews[part] ?? `/files/${existingPart?.image}`} alt={t(label)} />
                  {/if}
                  <label class="bx--label" for="rig_{part}">{t('characters.rigImage')}</label>
                  <input
                    id="rig_{part}"
                    name="rig_{part}"
                    type="file"
                    accept="image/png,image/webp"
                    required={(part === 'torso' || part === 'head') && !existingPart}
                    onchange={(event) => previewRigPart(event, part)}
                  />
                  {#if existingPart && part !== 'torso' && part !== 'head'}
                    <label class="remove">
                      <input type="checkbox" name="remove_rig_{part}" bind:checked={removedRigParts[part]} /> {t('characters.remove')}
                    </label>
                  {/if}
                  <div class="rig-fields">
                    {#each rigFields as [field, fieldLabel] (field)}
                      <label class="rig-field" for="rig_{part}_{field}">
                        <span class="bx--label">{t(fieldLabel)}</span>
                        <input
                          id="rig_{part}_{field}"
                          name="rig_{part}_{field}"
                          type="number"
                          min="0"
                          max="1"
                          step="0.01"
                          required
                          bind:value={rigCoordinates[part][field]}
                        />
                      </label>
                    {/each}
                  </div>
                </fieldset>
              {/each}
            </div>
          </div>
        </section>
      {/if}

      <section aria-labelledby="expressions-heading">
        <h2 id="expressions-heading">{t('characters.expressions')}</h2>
        <p class="mute small">
          {renderType === 'sprite'
            ? t('characters.expressionHint')
            : renderType === 'rig'
              ? t('characters.rigExpressionHint')
              : t('characters.codeHint')}
        </p>
        <div class="expressions">
          {#each expressions as [key, label] (key)}
            <div>
              {#if renderType === 'sprite'}
                <label class="bx--label" for="sprite_{key}">{t(label)}{key === 'idle' ? ' *' : ''}</label>
                {#if character?.render_type === 'sprite' && character.expressions[key]}
                  <img class="sprite" src="/files/{character.expressions[key]}" alt={t(label)} />
                  <label class="remove"><input type="checkbox" name="remove_{key}" /> {t('characters.remove')}</label>
                {/if}
                <input
                  id="sprite_{key}"
                  name="sprite_{key}"
                  type="file"
                  accept="image/png,image/webp"
                  required={key === 'idle' && !(character?.render_type === 'sprite' && character.expressions.idle)}
                />
              {:else}
                <TextArea
                  id="expression_{key}"
                  name="expression_{key}"
                  labelText={t(label)}
                  rows={2}
                  maxlength={1000}
                  required={key === 'idle' && renderType === 'code'}
                  value={values?.expressions?.[key] ?? (character?.render_type === renderType ? character.expressions[key] : '') ?? ''}
                />
              {/if}
            </div>
          {/each}
        </div>
      </section>
      <div><Button type="submit" disabled={busy}>{t('characters.save')}</Button></div>
    </div>
  </form>
</Tile>
{#if character}
  <form
    method="POST"
    action="?/delete"
    onsubmit={(event) => {
      if (!confirm(t('characters.deleteConfirm'))) event.preventDefault();
    }}
    style="margin-top:16px"
  >
    <Button kind="danger" type="submit">{t('characters.delete')}</Button>
  </form>
{/if}

<style>
  .fields,
  .generate {
    display: grid;
    gap: 16px;
  }
  .fields {
    max-width: 800px;
  }
  section h2 {
    margin-bottom: 8px;
  }
  section p {
    margin-bottom: 12px;
  }
  input[type='file'] {
    display: block;
    margin: 8px 0;
    max-width: 100%;
  }
  .remove {
    display: block;
    margin: 8px 0;
  }
  .preview {
    display: block;
    max-width: 240px;
    max-height: 240px;
    object-fit: contain;
    margin: 12px 0;
  }
  .sprite {
    display: block;
    width: 100px;
    height: 100px;
    object-fit: contain;
    background: repeating-conic-gradient(#ddd 0% 25%, #fff 0% 50%) 50% / 16px 16px;
  }
  .generate {
    margin-top: 20px;
    justify-items: start;
  }
  .generate :global(.bx--form-item) {
    width: 100%;
  }
  .expressions {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 20px;
  }
  .rig-parts {
    display: grid;
    gap: 16px;
  }
  .rig-layout {
    display: grid;
    grid-template-columns: minmax(0, 320px) minmax(0, 1fr);
    gap: 20px;
    align-items: start;
  }
  .rig-preview-panel {
    position: sticky;
    top: 64px;
    min-width: 0;
    align-self: start;
    background: var(--cds-layer-01, #fff);
    z-index: 2;
  }
  @media (max-width: 640px) {
    .rig-layout {
      display: block;
    }
    .rig-preview-panel {
      top: 48px;
      display: flow-root;
    }
    .rig-preview-panel .rig-preview {
      width: min(100%, 180px, 30vh);
      margin: 8px auto;
    }
    .rig-preview-panel p {
      margin-bottom: 8px;
    }
    .rig-part {
      scroll-margin-top: calc(48px + min(180px, 30vh) + 64px);
    }
  }
  .rig-part {
    border: 1px solid var(--cds-border-subtle-01, #c6c6c6);
    padding: 16px;
    min-width: 0;
  }
  .rig-part legend {
    font-weight: 600;
    padding: 0 4px;
  }
  .rig-fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
    gap: 12px;
    margin-top: 12px;
  }
  .rig-field span {
    display: block;
  }
  .rig-field input {
    width: 100%;
    min-height: 40px;
    padding: 8px;
    border: 0;
    border-bottom: 1px solid #8d8d8d;
    background: var(--cds-field-01, #f4f4f4);
    color: inherit;
  }
  .rig-preview {
    position: relative;
    width: min(100%, 320px);
    aspect-ratio: 1;
    margin: 12px 0;
    overflow: hidden;
    border: 1px solid #8d8d8d;
    background: repeating-conic-gradient(#ddd 0% 25%, #fff 0% 50%) 50% / 16px 16px;
  }
  .rig-preview-part {
    position: absolute;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: grab;
    touch-action: none;
  }
  .rig-preview-part:active,
  .rig-pivot:active {
    cursor: grabbing;
  }
  .rig-preview-part img {
    width: 100%;
    height: 100%;
    display: block;
    pointer-events: none;
    user-select: none;
  }
  .rig-pivot {
    position: absolute;
    z-index: 1;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    background: transparent;
    transform: translate(-50%, -50%);
    cursor: grab;
    touch-action: none;
  }
  .rig-pivot::after {
    content: '';
    display: block;
    width: 10px;
    height: 10px;
    margin: auto;
    border: 2px solid white;
    border-radius: 50%;
    background: #da1e28;
    box-shadow: 0 0 0 1px #161616;
  }
</style>
