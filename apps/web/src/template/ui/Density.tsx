import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import { SegmentedControl } from './Content';
export type Density = 'compact' | 'normal' | 'comfortable';
const key = 'frontend-template.density.v1';
const DensityContext = createContext<{
  value: Density;
  setValue: (v: Density) => void;
}>({
  value: 'normal',
  setValue: () => {
    throw new Error('DensityProvider is required');
  },
});
const valid = (v: unknown): v is Density =>
  v === 'compact' || v === 'normal' || v === 'comfortable';
export function DensityProvider({ children }: { children: ReactNode }) {
  const [value, setValue] = useState<Density>(() => {
    try {
      const stored = localStorage.getItem(key);
      return valid(stored) ? stored : 'normal';
    } catch {
      return 'normal';
    }
  });
  useLayoutEffect(() => {
    document.documentElement.dataset.density = value;
    try {
      localStorage.setItem(key, value);
    } catch {
      /* private mode retains the active preference */
    }
    return () => {
      delete document.documentElement.dataset.density;
    };
  }, [value]);
  return (
    <DensityContext.Provider value={{ value, setValue }}>
      {children}
    </DensityContext.Provider>
  );
}
const densityLabels = {
  en: ['Interface density', 'Compact', 'Normal', 'Comfortable'],
  fa: ['تراکم رابط', 'فشرده', 'معمولی', 'راحت'],
  ar: ['كثافة الواجهة', 'مضغوط', 'عادي', 'مريح'],
  tr: ['Arayüz yoğunluğu', 'Kompakt', 'Normal', 'Rahat'],
  ru: ['Плотность интерфейса', 'Компактная', 'Обычная', 'Просторная'],
} as const;
export function DensityControl({
  locale = 'en',
  text,
}: {
  locale?: string;
  text?: readonly [string, string, string, string];
}) {
  const { value, setValue } = useContext(DensityContext);
  const labels =
    text ??
    densityLabels[locale.split('-')[0] as keyof typeof densityLabels] ??
    densityLabels.en;
  return (
    <SegmentedControl
      value={value}
      onChange={(v) => {
        if (valid(v)) setValue(v);
      }}
      label={labels[0]}
      options={[
        { value: 'compact', label: labels[1] },
        { value: 'normal', label: labels[2] },
        { value: 'comfortable', label: labels[3] },
      ]}
    />
  );
}
