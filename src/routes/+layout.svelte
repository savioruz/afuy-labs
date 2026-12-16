<script lang="ts">
  import '@fontsource/ibm-plex-sans/400.css';
  import '@fontsource/ibm-plex-sans/500.css';
  import '@fontsource/ibm-plex-sans/600.css';
  import '@fontsource/ibm-plex-mono/400.css';
  import 'carbon-components-svelte/css/g10.css';
  import '../app.css';
  import { page } from '$app/state';
  import {
    BadgeIndicator,
    Content,
    Header,
    HeaderUtilities,
    ProfileMenu,
    ProfileMenuDivider,
    ProfileMenuHeader,
    ProfileMenuItem,
    ProfileMenuList,
    SideNav,
    SideNavDivider,
    SideNavItems,
    SideNavLink,
    SideNavMenu,
    SideNavMenuItem,
    SkipToContent
  } from 'carbon-components-svelte';
  import { Add, Catalog, CheckmarkFilled, Dashboard, FolderOpen, Language, Logout, Settings, Task, Video } from 'carbon-icons-svelte';
  import { provideI18n } from '#lib/i18n/context.ts';
  import { LOCALES, translate, translator, type MessageKey } from '#lib/i18n/index.ts';

  let { data, children } = $props();
  let isSideNavOpen = $state(false);
  let localeForm = $state<HTMLFormElement | null>(null);
  let localeInput = $state<HTMLInputElement | null>(null);
  let logoutForm = $state<HTMLFormElement | null>(null);
  const t = $derived(translator(data.locale));
  provideI18n({ get locale() { return data.locale; }, t: (key, params) => translate(data.locale, key, params) });

  type NavItem = { href: string; labelKey: MessageKey };
  type NavLink = {
    href: string;
    labelKey: MessageKey;
    icon: typeof Dashboard;
    exact?: boolean;
    badge?: 'reviewCount' | 'runningJobs';
    prefix?: string;
    items?: NavItem[];
  };
  // Settings and Create are sections with their own pages; they live under them in the side nav.
  const SETTINGS_ITEMS: NavItem[] = [
    { href: '/settings/providers', labelKey: 'nav.settings.providers' },
    { href: '/settings/routes', labelKey: 'nav.settings.routes' },
    { href: '/settings/presets', labelKey: 'nav.settings.presets' },
    { href: '/settings/studio', labelKey: 'nav.settings.studio' },
    { href: '/settings/trending', labelKey: 'nav.settings.trending' },
    { href: '/settings/runtime', labelKey: 'nav.settings.runtime' },
    { href: '/settings/storage', labelKey: 'nav.settings.storage' }
  ];
  const CREATE_ITEMS: NavItem[] = [
    { href: '/create/topic', labelKey: 'nav.create.topic' },
    { href: '/create/link', labelKey: 'nav.create.link' },
    { href: '/create/trending', labelKey: 'nav.create.trending' },
    { href: '/create/music', labelKey: 'nav.create.music' }
  ];
  const links: NavLink[] = [
    { href: '/', labelKey: 'nav.dashboard', icon: Dashboard, exact: true },
    { href: '/create/topic', labelKey: 'nav.create', icon: Add, prefix: '/create', items: CREATE_ITEMS },
    { href: '/videos', labelKey: 'nav.videos', icon: Video },
    { href: '/review', labelKey: 'nav.review', icon: CheckmarkFilled, badge: 'reviewCount' },
    { href: '/styles', labelKey: 'nav.styles', icon: Catalog },
    { href: '/niches', labelKey: 'nav.niches', icon: FolderOpen },
    { href: '/jobs', labelKey: 'nav.jobs', icon: Task, badge: 'runningJobs' },
    { href: '/settings/providers', labelKey: 'nav.settings', icon: Settings, prefix: '/settings', items: SETTINGS_ITEMS }
  ];

  const isActive = (href: string, exact = false, prefix = href) => {
    const path = page.url.pathname;
    if (exact) return path === href;
    return path === prefix || path.startsWith(`${prefix}/`);
  };
  const badgeFor = (key?: NavLink['badge']) => (key === 'reviewCount' ? data.reviewCount : key === 'runningJobs' ? data.runningJobs : 0);

  function switchLocale(code: string) {
    if (!localeForm || !localeInput || code === data.locale) return;
    localeInput.value = code;
    localeForm.requestSubmit();
  }
</script>

{#if data.user}
  <!-- The profile menu triggers these plain form posts; they keep working without the same server actions as before. -->
  <form method="POST" action="/locale" bind:this={localeForm} hidden>
    <input type="hidden" name="next" value={page.url.pathname + page.url.search} />
    <input type="hidden" name="locale" value={data.locale} bind:this={localeInput} />
  </form>
  <form method="POST" action="/logout" bind:this={logoutForm} hidden></form>

  <Header companyName="Afuy" platformName="Webkit" href="/" bind:isSideNavOpen>
    <svelte:fragment slot="skipToContent"><SkipToContent /></svelte:fragment>
    <HeaderUtilities>
      <ProfileMenu iconDescription={data.user.username}>
        <ProfileMenuHeader name={data.user.username} username={t('nav.brand.tagline')} text="" />
        <ProfileMenuDivider />
        <ProfileMenuList>
          {#each LOCALES as code}
            <ProfileMenuItem icon={code === data.locale ? CheckmarkFilled : Language} on:click={() => switchLocale(code)}>
              {t(`locale.${code}` as MessageKey)}
            </ProfileMenuItem>
          {/each}
        </ProfileMenuList>
        <ProfileMenuDivider />
        <ProfileMenuList>
          <ProfileMenuItem icon={Logout} on:click={() => logoutForm?.requestSubmit()}>{t('nav.logout')}</ProfileMenuItem>
        </ProfileMenuList>
      </ProfileMenu>
    </HeaderUtilities>
  </Header>

  <SideNav bind:isOpen={isSideNavOpen} ariaLabel={t('nav.main')}>
    <SideNavItems>
      {#each links as link}
        {#if link.items}
          <SideNavMenu icon={link.icon} text={t(link.labelKey)} expanded={isActive(link.href, false, link.prefix)}>
            {#each link.items as item}
              <SideNavMenuItem href={item.href} text={t(item.labelKey)} isSelected={page.url.pathname === item.href} />
            {/each}
          </SideNavMenu>
        {:else}
          <SideNavLink icon={link.icon} href={link.href} text={t(link.labelKey)} isSelected={isActive(link.href, link.exact)}>
            <svelte:fragment slot="badge">{#if badgeFor(link.badge) > 0}<BadgeIndicator count={badgeFor(link.badge)} />{/if}</svelte:fragment>
          </SideNavLink>
        {/if}
      {/each}
      <SideNavDivider />
      <li class="nav-footer">{t('nav.footer')}</li>
    </SideNavItems>
  </SideNav>

  <Content>
    <div class="main-inner">
      {@render children()}
    </div>
  </Content>
{:else}
  {@render children()}
{/if}

<style>
  .nav-footer { list-style: none; padding: 8px 16px; font-size: 12px; line-height: 16px; color: var(--cds-text-helper, #6f6f6f); }
</style>
