import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Globe, LoaderCircle, X } from 'lucide-react';
import { ActionButton } from '@/template/ui/action-button';
import { Button } from '@/template/ui/Button';
import { SearchBox } from '@/template/ui/search-box';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from '@/template/shadcn/dialog';
import { languageNames, rtl, type Locale } from '@/i18n/registry';
import {
  displayLanguage,
  languageSuggestions,
  searchLanguages,
} from '@/i18n/preference';
import './header-language.css';
export type SelectLanguage = (next: Locale) => Promise<void>;
export function LanguagePicker({
  language,
  onSelect,
  header = false,
}: {
  language: Locale;
  onSelect: SelectLanguage;
  header?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(''),
    [busy, setBusy] = useState<Locale | null>(null),
    [failed, setFailed] = useState(false);
  const recommended = useMemo(
    () => (open ? languageSuggestions() : []),
    [open, language],
  );
  const items = useMemo(
    () => searchLanguages(query, language, recommended),
    [query, language, recommended],
  );
  function changeOpen(next: boolean) {
    if (!next && busy) return;
    setOpen(next);
    if (next) {
      setQuery('');
      setFailed(false);
    }
  }
  async function select(next: Locale) {
    if (busy) return;
    setBusy(next);
    setFailed(false);
    try {
      await onSelect(next);
      setOpen(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  }
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        {header ? (
          <ActionButton
            className="yt-header-control vision-language-toggle"
            aria-label={`${t('chooseLanguage')}: ${languageNames[language]}`}
            title={t('chooseLanguage')}
          >
            <Globe size={18} />
            <span lang={language} dir="auto">
              {languageNames[language]}
            </span>
          </ActionButton>
        ) : (
          <Button variant="outline" aria-label={t('chooseLanguage')}>
            <Globe size={17} />
            <span lang={language} dir="auto">
              {languageNames[language]}
            </span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        dir={rtl(language) ? 'rtl' : 'ltr'}
        showCloseButton={false}
        className="vision-language-dialog"
      >
        <div className="vision-language-heading">
          <DialogTitle>{t('chooseLanguage')}</DialogTitle>
          <DialogClose asChild>
            <Button
              variant="ghost"
              size="icon"
              disabled={!!busy}
              aria-label={t('close')}
            >
              <X size={18} />
            </Button>
          </DialogClose>
        </div>
        <DialogDescription className="sr-only">
          {t('searchLanguages')}
        </DialogDescription>
        <SearchBox
          value={query}
          onChange={setQuery}
          placeholder={t('searchLanguages')}
          ariaLabel={t('searchLanguages')}
          onSubmit={() => {
            if (items.length === 1) void select(items[0]!);
          }}
        />
        <div
          className="vision-language-list"
          role="group"
          aria-label={t('language')}
        >
          {items.map((code) => (
            <Button
              key={code}
              variant="ghost"
              className="vision-language-option"
              aria-pressed={language === code}
              disabled={!!busy}
              onClick={() => void select(code)}
            >
              <span className="vision-language-names">
                <strong lang={code} dir="auto">
                  {languageNames[code]}
                </strong>
                <small dir="auto">
                  {displayLanguage(code, language)} · <bdi>{code}</bdi>
                </small>
              </span>
              {recommended.includes(code) && code !== language && (
                <span className="vision-language-recommended">
                  {t('recommendedLanguages')}
                </span>
              )}
              {busy === code ? (
                <LoaderCircle size={17} className="animate-spin" />
              ) : language === code ? (
                <Check size={18} />
              ) : null}
            </Button>
          ))}
          {!items.length && <p role="status">{t('noLanguages')}</p>}
        </div>
        {failed && (
          <p role="alert" className="vision-error">
            {t('error')}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
