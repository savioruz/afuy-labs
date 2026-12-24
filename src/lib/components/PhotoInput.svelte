<script lang="ts">
  import { untrack } from 'svelte';
  import { Button, FileUploaderButton, RadioButton, RadioButtonGroup, TextInput } from 'carbon-components-svelte';
  import { ICONS } from '#lib/icons.js';
  import { useT } from '#lib/i18n/context.ts';

  let { initialSource, initialPhotos }: { initialSource?: string; initialPhotos?: { id: string; url: string; caption: string }[] } =
    $props();
  const t = useT();
  type PhotoRow = { id: number; url: string; caption: string };
  const PHOTO_MAX = 6;
  const PHOTO_ACCEPT = ['image/png', 'image/jpeg', 'image/webp'];
  // Names carry the row id (photoFile_3, photoUrl_3, photoCaption_3), so a removed row never shifts another.
  let nextPhotoId = untrack(() => (initialPhotos?.length ? Math.max(...initialPhotos.map((photo) => Number(photo.id) + 1)) : 1));
  let photoRows = $state<PhotoRow[]>(
    untrack(() =>
      initialPhotos?.length
        ? initialPhotos.map((photo) => ({ id: Number(photo.id), url: photo.url, caption: photo.caption }))
        : [{ id: 0, url: '', caption: '' }]
    )
  );
  let photoSource = $state(untrack(() => (initialSource === 'user' ? 'user' : 'web')));
  function addPhotoRow() {
    if (photoRows.length < PHOTO_MAX) photoRows.push({ id: nextPhotoId++, url: '', caption: '' });
  }
  function removePhotoRow(id: number) {
    if (photoRows.length > 1) photoRows = photoRows.filter((row) => row.id !== id);
    else photoRows[0] = { id: photoRows[0].id, url: '', caption: '' };
  }
</script>

<fieldset class="full photo-box" aria-describedby="photos-hint">
  <legend>{t('videoNew.photosTitle')}</legend>
  <p class="small mute" id="photos-hint">{t('videoNew.photosHint')}</p>
  <RadioButtonGroup
    name="photoSource"
    legendText={t('videoNew.photoSource')}
    bind:selected={photoSource}
    helperText={photoSource === 'user' ? t('videoNew.photoSourceUserHint') : t('videoNew.photoSourceWebHint')}
  >
    <RadioButton value="web" labelText={t('videoNew.photoSourceWeb')} />
    <RadioButton value="user" labelText={t('videoNew.photoSourceUser')} />
  </RadioButtonGroup>
  <div class="photo-rows">
    {#each photoRows as row, index (row.id)}
      <div class="photo-row">
        <span class="photo-num" aria-hidden="true">{index + 1}</span>
        <div class="photo-cell">
          <label class="bx--label" for="photoFile-{row.id}">
            {t('videoNew.photoFile')}{index === 0 ? ' · ' + t('videoNew.photoFirst') : ''}
          </label>
          <FileUploaderButton
            id="photoFile-{row.id}"
            name="photoFile_{row.id}"
            labelText={t('videoNew.photoFile')}
            kind="tertiary"
            size="small"
            accept={PHOTO_ACCEPT}
            aria-describedby="photos-hint"
          />
        </div>
        <TextInput
          id="photoUrl-{row.id}"
          name="photoUrl_{row.id}"
          labelText={t('videoNew.photoOr')}
          type="url"
          bind:value={row.url}
          placeholder="https://…"
          aria-describedby="photos-hint"
        />
        <TextInput
          id="photoCaption-{row.id}"
          name="photoCaption_{row.id}"
          labelText={t('videoNew.photoCaption')}
          maxlength={160}
          bind:value={row.caption}
          placeholder={t('videoNew.photoCaptionPlaceholder')}
          aria-describedby="photos-hint"
        />
        <div class="photo-remove">
          <Button
            kind="ghost"
            size="small"
            iconOnly
            icon={ICONS.close}
            iconDescription={t('videoNew.photoRemoveAria', { n: index + 1 })}
            title={t('videoNew.photoRemove')}
            hideTooltip
            on:click={() => removePhotoRow(row.id)}
          />
        </div>
      </div>
    {/each}
  </div>
  <div>
    <Button kind="ghost" size="small" icon={ICONS.add} disabled={photoRows.length >= PHOTO_MAX} on:click={addPhotoRow}>
      {t('videoNew.photoAdd', { n: photoRows.length, max: PHOTO_MAX })}
    </Button>
  </div>
  <span class="small mute">{t('videoNew.photoCaptionHint')}</span>
</fieldset>

<style>
  .photo-box {
    border: 1px solid var(--border);
    background: var(--surface);
    padding: 14px 16px;
    gap: 10px;
  }
  .photo-box > legend {
    font-size: 14px;
    font-weight: 600;
    color: var(--text);
    padding: 0 4px;
    margin-left: -4px;
  }
  .photo-rows {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .photo-row {
    display: grid;
    grid-template-columns: 24px minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) 32px;
    gap: 10px;
    align-items: end;
    padding: 10px;
    background: var(--bg);
    border: 1px solid var(--border);
  }
  .photo-cell {
    display: flex;
    flex-direction: column;
  }
  .photo-num {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    display: grid;
    place-items: center;
    font: 500 11px/1 var(--mono);
    color: var(--text-2);
    margin-bottom: 9px;
  }
  .photo-remove {
    display: flex;
    align-items: flex-end;
    min-height: 32px;
  }
  @media (max-width: 820px) {
    .photo-row {
      grid-template-columns: 24px minmax(0, 1fr) 32px;
    }
    .photo-row > :not(.photo-num):not(.photo-remove) {
      grid-column: 2;
    }
    .photo-remove {
      grid-column: 3;
      grid-row: 1;
      align-self: start;
    }
    .photo-num {
      grid-row: 1;
      align-self: start;
      margin-top: 20px;
    }
  }
</style>
