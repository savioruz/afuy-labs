<script lang="ts">
  import Icon from '#lib/components/Icon.svelte';
  import { useT } from '#lib/i18n/context.ts';
  import { LOCALES, type MessageKey } from '#lib/i18n/index.ts';

  let { data, form } = $props();
  const t = useT();
</script>

<svelte:head><title>{data.setup ? t('login.pageTitleSetup') : t('login.pageTitleSignIn')}</title></svelte:head>

<div class="auth">
  <div class="auth-card">
    <div class="auth-brand">
      <span class="brand-mark" aria-hidden="true">AW</span>
      <div>
        <div class="brand-name">Afuy Webkit</div>
        <div class="brand-sub">{t('nav.brand.tagline')}</div>
      </div>
      <span class="spacer"></span>
      <form method="POST" action="/locale" class="inline-form">
        <input type="hidden" name="next" value="/login" />
        <select name="locale" value={data.locale} aria-label={t('nav.language')} onchange={(event) => event.currentTarget.form?.requestSubmit()}>
          {#each LOCALES as code}
            <option value={code}>{t(`locale.${code}` as MessageKey)}</option>
          {/each}
        </select>
      </form>
    </div>

    {#if data.setup}
      <h1>{t('login.setupTitle')}</h1>
      <p class="sub">{t('login.setupSub')}</p>
      <form method="POST">
        <div class="field">
          <label for="username">{t('login.username')}</label>
          <input id="username" name="username" type="text" autocomplete="username" required minlength="3" value={form?.username ?? ''} />
        </div>
        <div class="field">
          <label for="password">{t('login.password')}</label>
          <input id="password" name="password" type="password" autocomplete="new-password" required minlength="8" />
          <span class="hint">{t('login.passwordHint')}</span>
        </div>
        <div class="field">
          <label for="confirm">{t('login.confirm')}</label>
          <input id="confirm" name="confirm" type="password" autocomplete="new-password" required minlength="8" />
        </div>
        {#if form?.error}<p class="error-note">{form.error}</p>{/if}
        <button class="btn" type="submit"><Icon name="user--avatar" /> {t('login.createAccount')}</button>
      </form>
    {:else}
      <h1>{t('login.signInTitle')}</h1>
      <p class="sub">{t('login.signInSub')}</p>
      <form method="POST">
        <div class="field">
          <label for="username">{t('login.username')}</label>
          <input id="username" name="username" type="text" autocomplete="username" required value={form?.username ?? ''} />
        </div>
        <div class="field">
          <label for="password">{t('login.password')}</label>
          <input id="password" name="password" type="password" autocomplete="current-password" required />
        </div>
        {#if form?.error}<p class="error-note">{form.error}</p>{/if}
        <button class="btn" type="submit"><Icon name="logout" /> {t('login.signIn')}</button>
      </form>
    {/if}

    <p class="legal">{t('login.legal')}</p>
  </div>
</div>
