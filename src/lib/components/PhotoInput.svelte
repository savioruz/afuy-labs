<script lang="ts">
  import { untrack } from 'svelte';
  import Icon from '#lib/components/Icon.svelte';
  import { useT } from '#lib/i18n/context.ts';

  let { initialSource, initialPhotos }: { initialSource?: string; initialPhotos?: { id: string; url: string; caption: string }[] } = $props();
  const t = useT();
  type PhotoRow = { id: number; url: string; caption: string };
  const PHOTO_MAX = 6;
  // Names carry the row id (photoFile_3, photoUrl_3, photoCaption_3), so a removed row never shifts another.
  let nextPhotoId = untrack(() => (initialPhotos?.length ? Math.max(...initialPhotos.map((photo) => Number(photo.id) + 1)) : 1));
  let photoRows = $state<PhotoRow[]>(
    untrack(() => (initialPhotos?.length ? initialPhotos.map((photo) => ({ id: Number(photo.id), url: photo.url, caption: photo.caption })) : [{ id: 0, url: '', caption: '' }]))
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

<fieldset class="field full photo-box" aria-describedby="photos-hint">
  <legend>{t('videoNew.photosTitle')}</legend>
  <p class="hint" id="photos-hint">{t('videoNew.photosHint')}</p>
  <div class="choices" role="radiogroup" aria-label={t('videoNew.photoSource')}>
    <label class="choice"><input type="radio" name="photoSource" value="web" bind:group={photoSource} /> {t('videoNew.photoSourceWeb')}</label>
    <label class="choice"><input type="radio" name="photoSource" value="user" bind:group={photoSource} /> {t('videoNew.photoSourceUser')}</label>
  </div>
  <span class="hint">{photoSource === 'user' ? t('videoNew.photoSourceUserHint') : t('videoNew.photoSourceWebHint')}</span>
  <div class="photo-rows">
    {#each photoRows as row, index (row.id)}
      <div class="photo-row">
        <span class="photo-num" aria-hidden="true">{index + 1}</span>
        <div class="field">
          <label for="photoFile-{row.id}">{t('videoNew.photoFile')}{index === 0 ? ' · ' + t('videoNew.photoFirst') : ''}</label>
          <input id="photoFile-{row.id}" name="photoFile_{row.id}" type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="photos-hint" />
        </div>
        <div class="field">
          <label for="photoUrl-{row.id}">{t('videoNew.photoOr')}</label>
          <input id="photoUrl-{row.id}" name="photoUrl_{row.id}" type="url" bind:value={row.url} placeholder="https://…" aria-describedby="photos-hint" />
        </div>
        <div class="field">
          <label for="photoCaption-{row.id}">{t('videoNew.photoCaption')}</label>
          <input id="photoCaption-{row.id}" name="photoCaption_{row.id}" type="text" maxlength="160" bind:value={row.caption} placeholder={t('videoNew.photoCaptionPlaceholder')} />
        </div>
        <button type="button" class="btn ghost sm photo-remove" onclick={() => removePhotoRow(row.id)} aria-label={t('videoNew.photoRemoveAria', { n: index + 1 })} title={t('videoNew.photoRemove')}>
          <Icon name="close" />
        </button>
      </div>
    {/each}
  </div>
  <div>
    <button type="button" class="btn ghost sm" onclick={addPhotoRow} disabled={photoRows.length >= PHOTO_MAX}>
      <Icon name="add" /> {t('videoNew.photoAdd', { n: photoRows.length, max: PHOTO_MAX })}
    </button>
  </div>
  <span class="hint">{t('videoNew.photoCaptionHint')}</span>
</fieldset>

<style>
  .photo-box { border: 1px solid var(--border); background: var(--surface); padding: 14px 16px; gap: 10px; }
  .photo-box > legend { font-size: 14px; font-weight: 600; color: var(--text); padding: 0 4px; margin-left: -4px; }
  .photo-box .hint { margin: 0; }
  .photo-rows { display: flex; flex-direction: column; gap: 10px; }
  .photo-row { display: grid; grid-template-columns: 24px minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) 32px; gap: 10px; align-items: end; padding: 10px; background: var(--bg); border: 1px solid var(--border); }
  .photo-num { width: 22px; height: 22px; border-radius: 50%; background: var(--surface); border: 1px solid var(--border-strong); display: grid; place-items: center; font: 500 11px/1 var(--mono); color: var(--text-2); margin-bottom: 9px; }
  .photo-remove { width: 32px; height: 32px; padding: 0; }
  @media (max-width: 820px) {
    .photo-row { grid-template-columns: 24px minmax(0, 1fr) 32px; }
    .photo-row .field { grid-column: 2; }
    .photo-remove { grid-column: 3; grid-row: 1; align-self: start; }
    .photo-num { grid-row: 1; align-self: start; margin-top: 20px; }
  }
</style>
