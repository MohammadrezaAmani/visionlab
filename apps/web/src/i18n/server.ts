import { registerLocale } from './register.ts';
import type { AddedLocale, LanguagePack } from './pack.ts';
import ckb from './data/ckb.ts';
import cs from './data/cs.ts';
import da from './data/da.ts';
import de from './data/de.ts';
import el from './data/el.ts';
import es from './data/es.ts';
import fi from './data/fi.ts';
import fr from './data/fr.ts';
import he from './data/he.ts';
import hi from './data/hi.ts';
import id from './data/id.ts';
import it from './data/it.ts';
import ja from './data/ja.ts';
import ko from './data/ko.ts';
import ku from './data/ku.ts';
import nb from './data/nb.ts';
import nl from './data/nl.ts';
import pl from './data/pl.ts';
import pt from './data/pt.ts';
import ro from './data/ro.ts';
import sv from './data/sv.ts';
import uk from './data/uk.ts';
import vi from './data/vi.ts';
import zh_Hans from './data/zh-Hans.ts';
import zh_Hant from './data/zh-Hant.ts';

export const allPacks: Record<AddedLocale, LanguagePack> = {
  ckb: ckb,
  cs: cs,
  da: da,
  de: de,
  el: el,
  es: es,
  fi: fi,
  fr: fr,
  he: he,
  hi: hi,
  id: id,
  it: it,
  ja: ja,
  ko: ko,
  ku: ku,
  nb: nb,
  nl: nl,
  pl: pl,
  pt: pt,
  ro: ro,
  sv: sv,
  uk: uk,
  vi: vi,
  'zh-Hans': zh_Hans,
  'zh-Hant': zh_Hant,
};
for (const [locale, pack] of Object.entries(allPacks))
  registerLocale(locale as AddedLocale, pack);
