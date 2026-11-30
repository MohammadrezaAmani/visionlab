import { lazy, Suspense, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Palette,
  Languages,
  SlidersHorizontal,
  Smartphone,
  Download,
  RefreshCw,
  Check,
} from 'lucide-react';
import { ActionButton } from '@/template/ui/action-button';
import { Button } from '@/template/ui/Button';
import { DensityControl } from '@/template/ui/Density';
import { LanguagePicker, type SelectLanguage } from './LanguagePicker';
import {
  baseThemes,
  builtInThemes,
  type BaseTheme,
} from '@/template/ui/theme-model';
import { type Language, type Key } from '@/vision/i18n';
import ModelDownloads from './ModelDownloads';
import { preferencesCopy } from './preferences-copy';
import { desktopBuild } from '@/lib/desktop';
import { getPwaStatus, checkPwaUpdate, activatePwaUpdate } from '@/lib/pwa';

const ThemeEditor = lazy(() =>
  import('@/template/ui/ThemeEditor').then((m) => ({ default: m.ThemeEditor })),
);
const themeLabels: Record<BaseTheme, Key> = {
  dark: 'themeDark',
  light: 'themeLight',
  mint: 'themeMint',
  oled: 'themeOled',
  ocean: 'themeOcean',
  emerald: 'themeEmerald',
  violet: 'themeViolet',
  graphite: 'themeGraphite',
  paper: 'themePaper',
  ice: 'themeIce',
  rose: 'themeRose',
  lavender: 'themeLavender',
  amber: 'themeAmber',
  copper: 'themeCopper',
  navy: 'themeNavy',
  forest: 'themeForest',
  plum: 'themePlum',
  contrast: 'themeContrast',
};
type Props = {
  language: Language;
  setLanguage: SelectLanguage;
  theme: BaseTheme;
  setTheme: (v: BaseTheme) => void;
  pwa: ReturnType<typeof getPwaStatus>;
  notice: string;
  onInstall: () => void;
  pwaAction: (action: () => Promise<boolean>) => Promise<void>;
};
export default function SettingsPage({
  language,
  setLanguage,
  theme,
  setTheme,
  pwa,
  notice,
  pwaAction,
  onInstall,
}: Props) {
  const { t } = useTranslation(),
    copy = preferencesCopy(language);
  return (
    <section className="page-content vision-preferences">
      <div className="page-heading">
        <div>
          <h1>
            <Palette size={29} />
            {t('settings')}
          </h1>
        </div>
      </div>
      <div className="settings-grid preferences-grid">
        <div className="panel-card preferences-theme-card">
          <h3>
            <Palette size={20} />
            {t('appearance')}
          </h3>
          <div className="theme-grid" role="group" aria-label={t('theme')}>
            {baseThemes.map((base) => (
              <ActionButton
                key={base}
                className={`theme-preview theme-${base}${theme === base ? ' theme-selected' : ''}`}
                style={
                  {
                    '--preview-page': builtInThemes[base].page,
                    '--preview-surface': builtInThemes[base].surface,
                    '--preview-text': builtInThemes[base].text,
                    '--preview-accent': builtInThemes[base].accent,
                    '--preview-line': builtInThemes[base].border,
                  } as CSSProperties
                }
                aria-pressed={theme === base}
                onClick={() => setTheme(base)}
              >
                <span className="vision-theme-sample" aria-hidden="true">
                  <span />
                  <span />
                  <span className="theme-bar" />
                </span>
                <span className="theme-text">{t(themeLabels[base])}</span>
                {theme === base && (
                  <Check
                    className="vision-theme-check"
                    size={15}
                    aria-hidden="true"
                  />
                )}
              </ActionButton>
            ))}
          </div>
        </div>
        <div className="panel-card vision-density-card">
          <h3>
            <SlidersHorizontal size={20} />
            {t('interfaceDensity')}
          </h3>
          <DensityControl
            locale={language}
            text={[
              t('interfaceDensity'),
              t('compact'),
              t('normal'),
              t('comfortable'),
            ]}
          />
        </div>
        <div className="panel-card">
          <h3>
            <Languages size={20} />
            {t('language')}
          </h3>
          <div className="form-stack">
            <LanguagePicker language={language} onSelect={setLanguage} />
          </div>
        </div>
        <div className="panel-card ds-theme-settings">
          <Suspense fallback={<p role="status">{t('loading')}</p>}>
            <ThemeEditor locale={language} />
          </Suspense>
        </div>
        <ModelDownloads language={language} />
        {!desktopBuild && (
          <div className="panel-card pwa-settings">
            <h3>
              <Smartphone size={20} />
              PWA
            </h3>
            <div className="vision-actions">
              <Button
                variant="outline"
                disabled={pwa.installed || (!pwa.installable && !pwa.ios)}
                onClick={onInstall}
              >
                <Download size={16} />
                {pwa.installed ? copy.installed : t('install')}
              </Button>
              {pwa.updateAvailable ? (
                <Button onClick={activatePwaUpdate}>
                  <RefreshCw size={16} />
                  {t('applyUpdate')}
                </Button>
              ) : (
                <Button
                  variant="outline"
                  disabled={!pwa.registered}
                  onClick={() => void pwaAction(checkPwaUpdate)}
                >
                  <RefreshCw size={16} />
                  {t('update')}
                </Button>
              )}
            </div>
            {(notice || pwa.error) && (
              <p role="status">{notice || pwa.error}</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
