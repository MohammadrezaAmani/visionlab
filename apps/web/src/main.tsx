import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { i18n, prepareLanguage } from './vision/i18n';
import { deviceLanguage } from './i18n/preference';
import { landingLanguagePath } from './i18n/startup';
import { parseRoute, rtl } from './seo/content';
import ErrorBoundary from './components/common/ErrorBoundary';
import { initPwa } from './lib/pwa';
import { desktopBuild } from './lib/desktop';
import './styles.css';
import './refined.css';
import './design-system.css';
import './shell.css';
import './mobile-fixes.css';
import './pwa.css';
import './template/template.css';
import './template/controls.css';
import './vision/vision.css';
import './app/settings.css';

async function bootstrap() {
  const base = import.meta.env.BASE_URL;
  const pathname = desktopBuild
    ? location.hash.slice(1).split('?')[0] || '/'
    : location.pathname;
  const target = landingLanguagePath(pathname, base, deviceLanguage());
  const relative = (path: string) =>
    path.startsWith(base) ? '/' + path.slice(base.length) : path;
  let language = parseRoute(relative(target ?? pathname)).locale;
  try {
    await prepareLanguage(language);
  } catch (error) {
    // An optional automatic language must not prevent the home page from loading.
    if (!target) throw error;
    language = parseRoute(relative(pathname)).locale;
    await prepareLanguage(language);
  }
  if (target && language !== 'en')
    history.replaceState(
      history.state,
      '',
      desktopBuild ? '#' + target : target + location.search + location.hash,
    );
  await i18n.changeLanguage(language);
  document.documentElement.lang = language;
  document.documentElement.dir = rtl(language) ? 'rtl' : 'ltr';
  createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>,
  );
}
initPwa();
void bootstrap().catch((error) => {
  console.error('VisionLab startup failed', error);
  // Keep the existing localized HTML and links if the language chunk cannot load.
  const root = document.getElementById('root');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = '↻';
  button.setAttribute('aria-label', 'Reload');
  button.addEventListener('click', () => location.reload());
  root?.append(button);
});
