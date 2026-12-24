<script lang="ts">
  import { Button, InlineNotification, PasswordInput, Select, SelectItem, TextInput, Tile } from 'carbon-components-svelte';
  import { ICONS } from '#lib/icons.js';
  import { useT } from '#lib/i18n/context.ts';
  import { LOCALES, type MessageKey } from '#lib/i18n/index.ts';

  let { data, form } = $props();
  const t = useT();
  const submitLocale = (event: Event) => (event.target as HTMLSelectElement).form?.requestSubmit();
</script>

<svelte:head>
  <title>{data.setup ? t('login.pageTitleSetup') : t('login.pageTitleSignIn')}</title>
</svelte:head>

<div class="auth">
  <Tile class="auth-tile">
    <div class="auth-brand">
      <span class="auth-mark" aria-hidden="true">AL</span>
      <div>
        <div class="auth-name">Afuy Labs</div>
        <div class="auth-tagline">{t('nav.brand.tagline')}</div>
      </div>
      <span class="spacer"></span>
      <form method="POST" action="/locale" class="inline-form">
        <input type="hidden" name="next" value="/login" />
        <Select name="locale" size="sm" labelText={t('nav.language')} hideLabel selected={data.locale} on:change={submitLocale}>
          {#each LOCALES as code}
            <SelectItem value={code} text={t(`locale.${code}` as MessageKey)} />
          {/each}
        </Select>
      </form>
    </div>

    {#if data.setup}
      <h1>{t('login.setupTitle')}</h1>
      <p class="auth-sub">{t('login.setupSub')}</p>
      <form method="POST" class="auth-form">
        <TextInput
          id="username"
          name="username"
          labelText={t('login.username')}
          autocomplete="username"
          required
          minlength={3}
          value={form?.username ?? ''}
        />
        <PasswordInput
          id="password"
          name="password"
          labelText={t('login.password')}
          helperText={t('login.passwordHint')}
          autocomplete="new-password"
          required
          minlength={8}
        />
        <PasswordInput id="confirm" name="confirm" labelText={t('login.confirm')} autocomplete="new-password" required minlength={8} />
        {#if form?.error}<InlineNotification kind="error" lowContrast hideCloseButton title={form.error} />{/if}
        <Button type="submit" icon={ICONS['user--avatar']}>{t('login.createAccount')}</Button>
      </form>
    {:else}
      <h1>{t('login.signInTitle')}</h1>
      <p class="auth-sub">{t('login.signInSub')}</p>
      <form method="POST" class="auth-form">
        <TextInput
          id="username"
          name="username"
          labelText={t('login.username')}
          autocomplete="username"
          required
          value={form?.username ?? ''}
        />
        <PasswordInput id="password" name="password" labelText={t('login.password')} autocomplete="current-password" required />
        {#if form?.error}<InlineNotification kind="error" lowContrast hideCloseButton title={form.error} />{/if}
        <Button type="submit" icon={ICONS.logout}>{t('login.signIn')}</Button>
      </form>
    {/if}

    <p class="auth-legal">{t('login.legal')}</p>
  </Tile>
</div>

<style>
  .auth {
    min-height: 100vh;
    display: grid;
    place-items: center;
    padding: 24px;
  }
  .auth :global(.auth-tile) {
    width: 100%;
    max-width: 400px;
    padding: 32px;
  }
  .auth-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 24px;
  }
  .auth-mark {
    width: 24px;
    height: 24px;
    background: var(--cds-interactive, #0f62fe);
    color: #fff;
    display: grid;
    place-items: center;
    font: 600 12px/1 var(--mono, monospace);
  }
  .auth-name {
    font-weight: 600;
    font-size: 14px;
    letter-spacing: 0.01em;
  }
  .auth-tagline {
    font: 400 11px/14px var(--mono, monospace);
    color: var(--cds-text-helper, #6f6f6f);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  h1 {
    font-size: 20px;
    margin-bottom: 4px;
  }
  .auth-sub {
    color: var(--cds-text-secondary, #525252);
    font-size: 13px;
    margin: 0 0 24px;
  }
  .auth-form {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .auth-legal {
    margin-top: 24px;
    padding-top: 16px;
    border-top: 1px solid var(--cds-border-subtle, #e0e0e0);
    color: var(--cds-text-helper, #6f6f6f);
    font-size: 11px;
    line-height: 16px;
  }
</style>
