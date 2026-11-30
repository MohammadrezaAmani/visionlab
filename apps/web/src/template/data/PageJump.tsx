import { useEffect, useState } from 'react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { parseDecimal } from '../forms/model';
export function PageJump({
  page,
  pages,
  locale,
  onChange,
}: {
  page: number;
  pages: number;
  locale: string;
  onChange: (page: number) => void;
}) {
  const [draft, setDraft] = useState(String(page + 1));
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  useEffect(() => setDraft(String(page + 1)), [page]);
  const value = parseDecimal(draft),
    valid =
      value !== undefined &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= pages;
  return (
    <div className="tpl-page-jump">
      <Input
        dir="ltr"
        inputMode="numeric"
        aria-label={t('شماره صفحه', 'Page number')}
        aria-invalid={!valid}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (valid) onChange(value - 1);
          }
        }}
      />
      <span aria-label={t('تعداد صفحات', 'Page count')}>
        / {new Intl.NumberFormat(locale).format(pages)}
      </span>
      <Button
        type="button"
        onClick={() => {
          if (valid) onChange(value - 1);
        }}
        variant="outline"
        size="sm"
        disabled={!valid || value === page + 1}
      >
        {t('برو', 'Go')}
      </Button>
    </div>
  );
}
