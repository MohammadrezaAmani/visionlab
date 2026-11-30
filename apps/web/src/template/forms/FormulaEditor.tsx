import './rich-editor.css';
import { useRef, useState } from 'react';
import { FunctionSquare } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SearchSelect } from './controls';
import {
  formulaFunctions,
  validFormulaSyntax,
  type CellResult,
} from '../data/sheet-formula';
/** Controlled formula editing with function insertion at the caret. Domain evaluation belongs to the caller. */
export function FormulaEditor({
  value,
  onChange,
  locale = 'en',
  disabled,
  id,
  references = [],
  evaluate,
}: {
  value: string;
  onChange: (v: string) => void;
  locale?: string;
  disabled?: boolean;
  id?: string;
  references?: readonly { value: string; label: string }[];
  evaluate?: (formula: string) => CellResult;
}) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b);
  const input = useRef<HTMLInputElement>(null),
    [selection, setSelection] = useState<[number, number]>([
      value.length,
      value.length,
    ]);
  const valid = !value || validFormulaSyntax(value),
    result = value && valid && evaluate ? evaluate(value) : undefined;
  function insert(token: string, fn = false) {
    let [start, end] = selection;
    start = Math.min(start, value.length);
    end = Math.min(end, value.length);
    const prefix = value.slice(0, start),
      lead = value.startsWith('=') ? '' : '=';
    const inserted = fn ? `${token}()` : token;
    onChange(lead + prefix + inserted + value.slice(end));
    const caret = lead.length + start + inserted.length - (fn ? 1 : 0);
    setSelection([caret, caret]);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(caret, caret);
    });
  }
  return (
    <div className="formula-control">
      <div className="formula-input">
        <FunctionSquare size={18} />
        <Input
          ref={input}
          id={id}
          value={value}
          dir="ltr"
          disabled={disabled}
          placeholder="=SUM(A1:B1)"
          aria-invalid={!valid}
          onChange={(e) => {
            onChange(e.target.value);
            setSelection([
              e.target.selectionStart ?? e.target.value.length,
              e.target.selectionEnd ?? e.target.value.length,
            ]);
          }}
          onSelect={(e) =>
            setSelection([
              e.currentTarget.selectionStart ?? 0,
              e.currentTarget.selectionEnd ?? 0,
            ])
          }
        />
      </div>
      <div className="formula-tools">
        <SearchSelect
          locale={locale}
          disabled={disabled}
          placeholder={t('افزودن تابع', 'Insert function')}
          value={[]}
          options={formulaFunctions.map((f) => ({ value: f, label: f }))}
          onChange={(v) => {
            if (v[0]) insert(v[0], true);
          }}
        />
        {references.length > 0 && (
          <SearchSelect
            locale={locale}
            disabled={disabled}
            placeholder={t('درج ارجاع', 'Insert reference')}
            value={[]}
            options={[...references]}
            onChange={(v) => {
              if (v[0]) insert(v[0]);
            }}
          />
        )}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={disabled || !value}
          onClick={() => onChange('')}
        >
          {t('پاک‌کردن', 'Clear')}
        </Button>
      </div>
      {!valid && (
        <small role="alert" className="tpl-error">
          {t('ساختار فرمول معتبر نیست.', 'Invalid formula syntax.')}
        </small>
      )}
      {result !== undefined && (
        <output dir="auto">
          {t('نتیجه:', 'Result:')} {result}
        </output>
      )}
    </div>
  );
}
