<script lang="ts">
  import { untrack } from 'svelte';
  import { Breadcrumb, BreadcrumbItem, Button, InlineNotification, Select, SelectItem, TextArea, TextInput, Tile } from 'carbon-components-svelte';
  import { useT } from '#lib/i18n/context.ts';

  let { data, form } = $props();
  const t = useT();
  const expressions = [
    ['idle', 'characters.idle'], ['shocked', 'characters.shocked'], ['confused', 'characters.confused'],
    ['smug', 'characters.smug'], ['explaining', 'characters.explaining'], ['talking', 'characters.talking']
  ] as const;
  const character = $derived(data.character);
  const values = $derived(form?.values);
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

<svelte:head><title>{character ? t('characters.edit') : t('characters.new')}</title></svelte:head>
<Breadcrumb noTrailingSlash style="margin-bottom:12px">
  <BreadcrumbItem href="/characters">{t('characters.title')}</BreadcrumbItem>
  <BreadcrumbItem isCurrentPage>{character?.name ?? t('characters.new')}</BreadcrumbItem>
</Breadcrumb>
<div class="page-head"><div class="titles"><h1>{character ? t('characters.edit') : t('characters.new')}</h1>{#if character}<p class="sub">{t('characters.version', { version: character.version_no })}</p>{/if}</div></div>
{#if form?.error}<InlineNotification kind="error" lowContrast hideCloseButton role="alert" subtitle={form.error} />{/if}

<Tile style="margin-top:16px">
  <form method="POST" action="?/save" enctype="multipart/form-data">
    <div class="fields">
      <TextInput id="name" name="name" labelText={t('characters.name')} bind:value={name} required maxlength={120} />
      <TextArea id="description" name="description" labelText={t('characters.description')} bind:value={description} rows={4} maxlength={4000} />
      <TextArea id="visual_rules" name="visual_rules" labelText={t('characters.rules')} bind:value={visualRules} rows={5} maxlength={12000} />
      <Select id="render_type" name="render_type" labelText={t('characters.render')} bind:selected={renderType}>
        <SelectItem value="sprite" text={t('characters.sprite')} />
        <SelectItem value="code" text={t('characters.code')} />
      </Select>
      {#if renderType === 'code'}
        <Select id="component_key" name="component_key" labelText={t('characters.component')} selected={values?.component_key || character?.component_key || 'bang-jo'}>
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
        <input id="reference_image" name="reference_image" type="file" accept="image/png,image/jpeg,image/webp" bind:this={referenceInput} onchange={previewReference} />
        {#if character?.reference_image}<label class="remove"><input type="checkbox" name="remove_reference" /> {t('characters.removeReference')}</label>{/if}
        <div class="generate">
          <TextArea id="prompt" labelText={t('characters.prompt')} bind:value={prompt} rows={3} />
          <Button kind="secondary" type="button" disabled={busy || !name.trim()} on:click={generateReference}>{busy ? t('characters.generating') : t('characters.generate')}</Button>
          {#if generationError}<InlineNotification kind="error" lowContrast hideCloseButton role="alert" subtitle={generationError} />{/if}
        </div>
      </section>

      <section aria-labelledby="expressions-heading">
        <h2 id="expressions-heading">{t('characters.expressions')}</h2>
        <p class="mute small">{renderType === 'sprite' ? t('characters.expressionHint') : t('characters.codeHint')}</p>
        <div class="expressions">
          {#each expressions as [key, label] (key)}
            <div>
              {#if renderType === 'sprite'}
                <label class="bx--label" for="sprite_{key}">{t(label)}{key === 'idle' ? ' *' : ''}</label>
                {#if character?.render_type === 'sprite' && character.expressions[key]}
                  <img class="sprite" src="/files/{character.expressions[key]}" alt={t(label)} />
                  <label class="remove"><input type="checkbox" name="remove_{key}" /> {t('characters.remove')}</label>
                {/if}
                <input id="sprite_{key}" name="sprite_{key}" type="file" accept="image/png,image/webp" required={key === 'idle' && !(character?.render_type === 'sprite' && character.expressions.idle)} />
              {:else}
                <TextArea id="expression_{key}" name="expression_{key}" labelText={t(label)} rows={2} maxlength={1000} required={key === 'idle'} value={values?.expressions?.[key] ?? (character?.render_type === 'code' ? character.expressions[key] : '') ?? ''} />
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
  <form method="POST" action="?/delete" onsubmit={(event) => { if (!confirm(t('characters.deleteConfirm'))) event.preventDefault(); }} style="margin-top:16px">
    <Button kind="danger" type="submit">{t('characters.delete')}</Button>
  </form>
{/if}

<style>
  .fields, .generate { display: grid; gap: 16px; }
  .fields { max-width: 800px; }
  section h2 { margin-bottom: 8px; }
  section p { margin-bottom: 12px; }
  input[type='file'] { display: block; margin: 8px 0; max-width: 100%; }
  .remove { display: block; margin: 8px 0; }
  .preview { display: block; max-width: 240px; max-height: 240px; object-fit: contain; margin: 12px 0; }
  .sprite { display: block; width: 100px; height: 100px; object-fit: contain; background: repeating-conic-gradient(#ddd 0% 25%, #fff 0% 50%) 50% / 16px 16px; }
  .generate { margin-top: 20px; justify-items: start; }
  .generate :global(.bx--form-item) { width: 100%; }
  .expressions { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 20px; }
</style>
