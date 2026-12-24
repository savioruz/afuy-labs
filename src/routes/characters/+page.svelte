<script lang="ts">
  import { Button, EmptyState, Tag, Tile } from 'carbon-components-svelte';
  import { useT } from '#lib/i18n/context.ts';
  let { data } = $props();
  const t = useT();
</script>

<svelte:head>
  <title>{t('characters.title')}</title>
</svelte:head>
<div class="page-head">
  <div class="titles">
    <h1>{t('characters.title')}</h1>
    <p class="sub">{t('characters.sub')}</p>
  </div>
  <div class="page-actions"><Button href="/characters/new">{t('characters.add')}</Button></div>
</div>

{#if data.characters.length === 0}
  <EmptyState titleText={t('characters.empty')} />
{:else}
  <div class="character-grid">
    {#each data.characters as character (character.id)}
      <Tile>
        {#if character.reference_image}
          <a href="/characters/{character.id}" aria-label={character.name}>
            <img class="preview" src="/files/{character.reference_image}" alt="" loading="lazy" />
          </a>
        {/if}
        <div class="details">
          <h2><a href="/characters/{character.id}">{character.name}</a></h2>
          <p class="mute small">{t('characters.version', { version: character.version_no })}</p>
          <p>{character.description}</p>
          <Tag>{t(character.render_type === 'code' ? 'characters.code' : 'characters.sprite')}</Tag>
          <div><Button kind="ghost" size="small" href="/characters/{character.id}">{t('characters.edit')}</Button></div>
        </div>
      </Tile>
    {/each}
  </div>
{/if}

<style>
  .character-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
    gap: 16px;
    margin-top: 16px;
  }
  .preview {
    display: block;
    width: 100%;
    aspect-ratio: 4 / 3;
    object-fit: contain;
    background: var(--cds-layer-02, #f4f4f4);
  }
  .details {
    display: grid;
    gap: 8px;
    margin-top: 12px;
  }
  .details h2 {
    font-size: 1.25rem;
  }
</style>
