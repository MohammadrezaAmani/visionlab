import { Link } from 'react-router-dom';
import {
  toolContent,
  pageLabels,
  locales,
  route,
  tools,
  type Locale,
  type Tool,
  type Page,
} from './content';
import { readSponsors, type Placement } from './ads';
import './seo.css';
import { toolGuide, faqHeading } from './guide';
import { languageNames, hreflang } from '../i18n/registry';
import { savePreference } from '../i18n/preference';
import { desktopBuild } from '../lib/desktop';
const sponsors = readSponsors(import.meta.env.VITE_SPONSORS);
export function AdSlot({
  placement,
  locale,
}: {
  placement: Placement;
  locale: Locale;
}) {
  if (desktopBuild) return null;
  const sponsor = sponsors[placement];
  const preview =
    import.meta.env.DEV || import.meta.env.VITE_AD_PREVIEW === '1';
  if (!sponsor && !preview) return null;
  return (
    <aside
      className={`vision-ad vision-ad-${placement}`}
      aria-label={pageLabels(locale).ad}
      data-ad-slot={placement}
    >
      <small>{pageLabels(locale).ad}</small>
      {sponsor && (
        <a
          rel="sponsored noopener noreferrer"
          target="_blank"
          href={sponsor.url}
        >
          <strong>{sponsor.title}</strong>
          <span>{sponsor.description}</span>
        </a>
      )}
    </aside>
  );
}
export function FooterLinks({ locale, page }: { locale: Locale; page: Page }) {
  const l = pageLabels(locale);
  return (
    <footer className="vision-seo-footer">
      <nav aria-label={l.related}>
        {tools
          .filter((p) => p !== page)
          .map((p) => (
            <Link key={p} to={route(locale, p)}>
              {toolContent(locale)[p].heading}
            </Link>
          ))}
        <Link to={route(locale, 'privacy')}>{l.privacy}</Link>
      </nav>
      {page !== '404' && (
        <nav aria-label={l.language}>
          {locales.map((lang) => (
            <Link
              key={lang}
              lang={lang}
              hrefLang={hreflang(lang)}
              dir="auto"
              aria-current={lang === locale ? 'page' : undefined}
              to={route(lang, page)}
              onClick={(event) => {
                if (
                  !event.ctrlKey &&
                  !event.metaKey &&
                  !event.shiftKey &&
                  !event.altKey &&
                  event.button === 0
                )
                  savePreference(lang);
              }}
            >
              {languageNames[lang]}
            </Link>
          ))}
        </nav>
      )}
    </footer>
  );
}
export function ToolGuide({ locale, page }: { locale: Locale; page: Tool }) {
  const c = toolContent(locale)[page];
  return (
    <section className="panel-card vision-guide">
      <h2>{c.heading}</h2>
      <p>{c.body}</p>
      <h3>{pageLabels(locale).how}</h3>
      <ol>
        {c.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <h3>{faqHeading(locale)}</h3>
      <div className="vision-guide-questions">
        {toolGuide(locale)[page].questions.map(([q, a]) => (
          <section key={q}>
            <h4>{q}</h4>
            <p>{a}</p>
          </section>
        ))}
      </div>
    </section>
  );
}
