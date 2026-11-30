import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  BrowserRouter,
  HashRouter,
  Link,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ScanLine,
  ListOrdered,
  Settings,
  Menu,
  X,
  PanelRightClose,
  PanelRightOpen,
  Moon,
  Sun,
  Download,
  LoaderCircle,
  Search,
  Images,
} from 'lucide-react';
import { ActionButton } from '@/template/ui/action-button';
import { useMobileKeyboard } from './useMobileKeyboard';
import { ThemeProvider } from '@/template/ui/ThemeProvider';
import {
  isBaseTheme,
  isLightTheme,
  type BaseTheme,
} from '@/template/ui/theme-model';
import { DensityProvider } from '@/template/ui/Density';
import { ConfirmProvider } from '@/template/ui/ConfirmProvider';
import { DirectionProvider } from '@/template/shadcn/direction';
import { TooltipProvider } from '@/template/shadcn/tooltip';
import { Button } from '@/template/ui/Button';
import { SearchBox } from '@/template/ui/search-box';
import { getPwaStatus, subscribePwa, installPwa } from '@/lib/pwa';
import { i18n, prepareLanguage, type Language } from '@/vision/i18n';
import { parseRoute, route, rtl, pageCopy } from '@/seo/content';
import { Head } from '@/seo/Head';
import { desktopBuild } from '@/lib/desktop';
import { LanguagePicker, type SelectLanguage } from './LanguagePicker';
import { savePreference } from '@/i18n/preference';
import './header-language.css';
import { FooterLinks, ToolGuide } from '@/seo/ToolExtras';
import { toolGuide } from '@/seo/guide';
import { navigationItems } from './navigation';
const InstallGuide = lazy(() =>
  import('./InstallGuide').then((m) => ({ default: m.InstallGuide })),
);
const SettingsPage = lazy(() => import('./SettingsPage'));
const ObjectTool = lazy(() => import('@/vision/ObjectTool'));
const PhotoOrganizer = lazy(() => import('@/vision/PhotoOrganizer'));
const navIcons = {
  'object-detection': ScanLine,
  'object-counter': ListOrdered,
  'photo-organizer': Images,
  settings: Settings,
} as const;
const nav = navigationItems.map((item) => ({
  ...item,
  icon: navIcons[item.page],
}));
function readTheme(): BaseTheme {
  try {
    const v = localStorage.getItem('vision.theme');
    if (isBaseTheme(v)) return v;
  } catch {}
  return 'dark';
}
function storedSidebar() {
  try {
    return localStorage.getItem('vision.sidebar') !== 'collapsed';
  } catch {
    return true;
  }
}
function persist(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}
function Shell({
  language,
  setLanguage,
  theme,
  setTheme,
  localeError,
}: {
  language: Language;
  setLanguage: SelectLanguage;
  theme: BaseTheme;
  setTheme: (v: BaseTheme) => void;
  localeError: boolean;
}) {
  const { t } = useTranslation(),
    navigate = useNavigate(),
    location = useLocation(),
    [sidebar, setSidebar] = useState(storedSidebar),
    [mobile, setMobile] = useState(false),
    [search, setSearch] = useState(''),
    [navQuery, setNavQuery] = useState(''),
    [searchFocused, setSearchFocused] = useState(false),
    [pwa, setPwa] = useState(getPwaStatus),
    [notice, setNotice] = useState(''),
    [installGuide, setInstallGuide] = useState(false);
  const keyboardOpen = useMobileKeyboard();
  const searchRef = useRef<HTMLInputElement>(null),
    navSearchRef = useRef<HTMLInputElement>(null),
    expandForSearch = useRef(false);
  const { page } = parseRoute(location.pathname);
  const path = `/${page}/`;
  const settings = page === 'settings';
  const filtered = nav.filter((n) =>
    `${t(n.key)} ${n.key}`
      .toLocaleLowerCase()
      .includes(search.trim().toLocaleLowerCase()),
  );
  useEffect(() => {
    setMobile(false);
  }, [location.pathname]);
  useEffect(() => subscribePwa(setPwa), []);
  useEffect(() => {
    persist('vision.sidebar', sidebar ? 'expanded' : 'collapsed');
  }, [sidebar]);

  async function pwaAction(action: () => Promise<boolean>) {
    try {
      setNotice('');
      const result = await action();
      if (!result) setNotice(t('noUpdate'));
    } catch (e) {
      setNotice(String(e));
    }
  }
  async function onInstall() {
    if (pwa.installed) return;
    if (pwa.installable) {
      try {
        await installPwa();
      } catch (e) {
        setNotice(String(e));
      }
    } else if (pwa.ios) setInstallGuide(true);
  }
  const matches = (n: (typeof nav)[number]) =>
    `${t(n.key)} ${n.key}`
      .toLocaleLowerCase()
      .includes(navQuery.trim().toLocaleLowerCase());
  const toolNav = nav.filter((n) => n.key !== 'settings' && matches(n)),
    systemNav = nav.filter((n) => n.key === 'settings' && matches(n));
  function go(to: string) {
    searchRef.current?.blur();
    navSearchRef.current?.blur();
    navigate(route(language, parseRoute(to).page));
    setMobile(false);
    setSearch('');
    setSearchFocused(false);
  }
  useEffect(() => {
    if (sidebar && expandForSearch.current) {
      expandForSearch.current = false;
      navSearchRef.current?.focus();
    }
  }, [sidebar]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | undefined;
      if (document.querySelector('[role=dialog][data-state=open]')) return;
      if (
        (e.key === '/' &&
          !target?.closest('input,textarea,select,[contenteditable="true"]')) ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')
      ) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
      if (e.key === 'Escape') {
        setMobile(false);
        if (document.activeElement === searchRef.current) {
          setSearch('');
          setSearchFocused(false);
          searchRef.current?.blur();
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
  const links = (items: readonly (typeof nav)[number][], mobileNav = false) =>
    items.map((n) => {
      const active = path === n.path;
      return (
        <Link
          key={n.path}
          to={route(language, parseRoute(n.path).page)}
          onClick={() => {
            setMobile(false);
            setSearch('');
            setSearchFocused(false);
          }}
          title={t(n.key)}
          aria-label={t(n.key)}
          aria-current={active ? 'page' : undefined}
          className={`${mobileNav ? 'yt-mobile-nav-link' : 'yt-nav-link'} ${active ? 'is-active' : ''}`}
        >
          <n.icon
            size={mobileNav ? 20 : 19}
            strokeWidth={active ? 2.25 : 1.8}
          />
          <span className="yt-nav-text">
            {t(mobileNav ? n.mobileKey : n.key)}
          </span>
        </Link>
      );
    });
  const sidebarLabel = t(sidebar ? 'collapseSidebar' : 'expandSidebar');
  return (
    <div
      className="app-root app-v2 yt-app-shell vision-shell"
      data-mobile-keyboard-open={keyboardOpen}
    >
      {!desktopBuild && <Head locale={language} page={page} />}
      <header className="yt-topbar">
        <div className="yt-header-commands">
          {!pwa.installed && (pwa.installable || pwa.ios) && (
            <Button
              className="yt-add-button"
              size="sm"
              aria-label={t('install')}
              title={t('install')}
              onClick={() => void onInstall()}
            >
              <Download size={17} />
              <span>{t('install')}</span>
            </Button>
          )}
          <ActionButton
            className="yt-header-control yt-theme-toggle"
            aria-label={t('theme')}
            title={t('theme')}
            onClick={() => setTheme(isLightTheme(theme) ? 'dark' : 'light')}
          >
            {isLightTheme(theme) ? <Moon size={18} /> : <Sun size={18} />}
          </ActionButton>
          <LanguagePicker language={language} onSelect={setLanguage} header />
        </div>
        <div
          className="yt-header-search"
          onFocus={() => setSearchFocused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null))
              setSearchFocused(false);
          }}
        >
          <SearchBox
            inputRef={searchRef}
            value={search}
            onChange={setSearch}
            placeholder={t('search')}
            ariaLabel={t('search')}
            className="yt-global-search"
            onSubmit={() => {
              if (filtered[0]) go(filtered[0].path);
            }}
          />
          {searchFocused && search.trim() && (
            <div className="vision-search-results">
              {filtered.length ? (
                filtered.map((n) => (
                  <Button
                    key={n.path}
                    variant="ghost"
                    onClick={() => go(n.path)}
                  >
                    <n.icon size={16} />
                    {t(n.key)}
                  </Button>
                ))
              ) : (
                <span>{t('noSections')}</span>
              )}
            </div>
          )}
        </div>
        <div className="yt-header-identity">
          <ActionButton
            className="yt-header-control yt-mobile-menu-toggle"
            onClick={() => setMobile((v) => !v)}
            aria-controls="yt-desktop-sidebar"
            aria-expanded={mobile}
            aria-label={t('menu')}
          >
            <Menu size={21} />
          </ActionButton>
          <ActionButton
            className="yt-brand"
            onClick={() => go(route(language, 'object-detection'))}
            aria-label="VisionLab"
          >
            <span className="yt-brand-icon">
              <img
                src={`${import.meta.env.BASE_URL}icons/icon-48.png`}
                width={36}
                height={36}
                alt=""
              />
            </span>
            <span className="yt-brand-name">
              Vision<span>Lab</span>
            </span>
          </ActionButton>
          <ActionButton
            className="yt-header-control yt-desktop-collapse"
            aria-controls="yt-desktop-sidebar"
            aria-expanded={sidebar}
            aria-label={sidebarLabel}
            title={sidebarLabel}
            onClick={() => {
              setSidebar((v) => !v);
              setNavQuery('');
            }}
          >
            {sidebar ? (
              <PanelRightClose size={19} />
            ) : (
              <PanelRightOpen size={19} />
            )}
          </ActionButton>
        </div>
      </header>
      <div
        className="yt-shell-body"
        data-sidebar-collapsed={!sidebar}
        data-mobile-open={mobile}
      >
        <main className="yt-main" id="main-content">
          {localeError && (
            <p role="alert" className="vision-error">
              {t('error')} · {t('language')}
            </p>
          )}
          {settings ? (
            <Suspense
              fallback={
                <div className="vision-empty" role="status">
                  <LoaderCircle className="animate-spin" />
                  {t('loading')}
                </div>
              }
            >
              <SettingsPage
                {...{
                  language,
                  setLanguage,
                  theme,
                  setTheme,
                  pwa,
                  notice,
                  pwaAction,
                  onInstall,
                }}
              />
            </Suspense>
          ) : page === 'privacy' || page === '404' ? (
            <section className="vision-page">
              <h1>{pageCopy(language, page).heading}</h1>
              <div className="panel-card">{pageCopy(language, page).body}</div>
              <FooterLinks locale={language} page={page} />
            </section>
          ) : (
            <Suspense
              fallback={
                <div className="vision-page">
                  <header className="vision-page-heading">
                    <h1>{toolGuide(language)[page].heading}</h1>
                  </header>
                  <div className="vision-empty" role="status">
                    <LoaderCircle className="animate-spin" />
                    {t('loading')}
                  </div>
                  <ToolGuide locale={language} page={page} />
                  <FooterLinks locale={language} page={page} />
                </div>
              }
            >
              {page === 'photo-organizer' ? (
                <PhotoOrganizer locale={language} />
              ) : (
                <ObjectTool
                  key={page}
                  mode={page === 'object-counter' ? 'counter' : 'detection'}
                  locale={language}
                />
              )}
            </Suspense>
          )}
        </main>
        <aside
          id="yt-desktop-sidebar"
          className="yt-sidebar"
          aria-label={t('navigation')}
        >
          <div className="yt-sidebar-inner">
            <div className="yt-side-heading">
              <div className="yt-side-heading-icon">
                <img
                  src={`${import.meta.env.BASE_URL}icons/icon-48.png`}
                  width={36}
                  height={36}
                  alt=""
                />
              </div>
              <div className="yt-side-heading-copy">
                <strong>VisionLab</strong>
                <small>{t('tools')}</small>
              </div>
              <ActionButton
                className="yt-drawer-close"
                aria-label={t('close')}
                onClick={() => setMobile(false)}
              >
                <X size={18} />
              </ActionButton>
            </div>
            <div className="yt-side-search">
              {sidebar || mobile ? (
                <SearchBox
                  size="compact"
                  inputRef={navSearchRef}
                  value={navQuery}
                  onChange={setNavQuery}
                  placeholder={t('findSection')}
                  ariaLabel={t('findSection')}
                />
              ) : (
                <ActionButton
                  className="yt-side-search-compact"
                  onClick={() => {
                    expandForSearch.current = true;
                    setSidebar(true);
                  }}
                  title={t('findSection')}
                  aria-label={t('findSection')}
                >
                  <Search size={19} />
                </ActionButton>
              )}
            </div>
            {toolNav.length > 0 && (
              <section className="yt-nav-section">
                <h2 className="yt-section-caption">{t('tools')}</h2>
                <nav aria-label={t('tools')}>{links(toolNav)}</nav>
              </section>
            )}
            {systemNav.length > 0 && (
              <section className="yt-nav-section yt-nav-system">
                <h2 className="yt-section-caption">{t('settings')}</h2>
                <nav aria-label={t('settings')}>{links(systemNav)}</nav>
              </section>
            )}
            {navQuery.trim() && !toolNav.length && !systemNav.length && (
              <p className="yt-section-caption">{t('noSections')}</p>
            )}
            <div className="yt-side-footer">
              <span className="yt-side-footer-indicator" />
              <span className="yt-side-footer-copy">VisionLab</span>
            </div>
          </div>
        </aside>
      </div>
      {mobile && (
        <ActionButton
          className="yt-drawer-scrim"
          aria-label={t('close')}
          onClick={() => setMobile(false)}
        />
      )}
      <nav
        className="yt-mobile-nav vision-mobile-nav"
        aria-label={t('mobileNavigation')}
      >
        {links(nav, true)}
      </nav>
      {installGuide && (
        <Suspense fallback={null}>
          <InstallGuide
            open={installGuide}
            onOpenChange={setInstallGuide}
            language={language}
          />
        </Suspense>
      )}
    </div>
  );
}
function RoutedApp() {
  const location = useLocation(),
    navigate = useNavigate();
  const { locale: routeLanguage, page } = parseRoute(location.pathname);
  const [language, setDisplayedLanguage] = useState<Language>(routeLanguage),
    [localeError, setLocaleError] = useState(false),
    [theme, setTheme] = useState(readTheme);
  const dir = rtl(language) ? 'rtl' : 'ltr';
  // Prepare before changing URL for deliberate selections. No model, history or tool
  // component is remounted; existing work remains open while translations load.
  async function setLanguage(next: Language) {
    await prepareLanguage(next);
    savePreference(next);
    if (next !== routeLanguage || localeError)
      navigate({
        pathname: route(next, page === '404' ? 'object-detection' : page),
        search: location.search,
        hash: location.hash,
      });
  }
  useEffect(() => {
    let active = true;
    setLocaleError(false);
    void prepareLanguage(routeLanguage)
      .then(async () => {
        if (!active) return;
        await i18n.changeLanguage(routeLanguage);
        if (active) setDisplayedLanguage(routeLanguage);
      })
      .catch(() => {
        if (active) setLocaleError(true);
      });
    return () => {
      active = false;
    };
  }, [routeLanguage, location.key]);
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = dir;
  }, [language, dir]);
  useEffect(() => persist('vision.theme', theme), [theme]);
  return (
    <ThemeProvider base={theme}>
      <DensityProvider>
        <DirectionProvider dir={dir}>
          <TooltipProvider>
            <ConfirmProvider
              locale={language}
              dir={dir}
              actionLabels={{
                cancel: i18n.t('cancel', { lng: language }),
                confirm: i18n.t('confirm', { lng: language }),
              }}
            >
              <Shell
                {...{ language, setLanguage, theme, setTheme, localeError }}
              />
            </ConfirmProvider>
          </TooltipProvider>
        </DirectionProvider>
      </DensityProvider>
    </ThemeProvider>
  );
}
export default function App() {
  return desktopBuild ? (
    <HashRouter>
      <RoutedApp />
    </HashRouter>
  ) : (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <RoutedApp />
    </BrowserRouter>
  );
}
