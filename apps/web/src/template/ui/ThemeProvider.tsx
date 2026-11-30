import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  activeTheme,
  builtInThemes,
  decodeThemeLibrary,
  emptyThemes,
  themeStyle,
  themeStyleKeys,
  type BaseTheme,
  type ThemeLibrary,
} from './theme-model';
const key = 'frontend-template.themes.v1';
const Context = createContext<{
  base: BaseTheme;
  library: ThemeLibrary;
  setLibrary: (v: ThemeLibrary) => void;
  error: string;
} | null>(null);
function restore() {
  try {
    const raw = localStorage.getItem(key);
    return {
      library: raw ? decodeThemeLibrary(JSON.parse(raw)) : emptyThemes(),
      error: '',
    };
  } catch (e) {
    return {
      library: emptyThemes(),
      error: e instanceof Error ? e.message : String(e),
    };
  }
}
export function ThemeProvider({
  base,
  children,
}: {
  base: BaseTheme;
  children: ReactNode;
}) {
  const [state, setState] = useState(restore);
  const { library, error } = state;
  const selected = activeTheme(library, base);
  function setLibrary(v: ThemeLibrary) {
    const next = decodeThemeLibrary(v);
    let error = '';
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    setState({ library: next, error });
  }
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = base;
    const previous = themeStyleKeys.map(
      (k) =>
        [
          k,
          root.style.getPropertyValue(k),
          root.style.getPropertyPriority(k),
        ] as const,
    );
    for (const [k, v] of Object.entries(
      themeStyle(selected?.tokens ?? builtInThemes[base]),
    ))
      root.style.setProperty(k, v);
    const page = getComputedStyle(root).getPropertyValue('--page').trim();
    const scheme = getComputedStyle(root).colorScheme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', page);
    document
      .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
      ?.setAttribute(
        'content',
        scheme === 'light' ? 'default' : 'black-translucent',
      );
    return () => {
      for (const [k, v, priority] of previous) {
        if (v) root.style.setProperty(k, v, priority);
        else root.style.removeProperty(k);
      }
    };
  }, [base, selected]);
  return (
    <Context.Provider value={{ base, library, setLibrary, error }}>
      {children}
    </Context.Provider>
  );
}
export function useThemeLibrary() {
  const value = useContext(Context);
  if (!value) throw new Error('ThemeProvider is required');
  return value;
}
