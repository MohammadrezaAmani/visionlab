import { useId, useRef, useState } from 'react';
import { FunctionSquare } from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { SearchSelect } from './SearchSelect';
import {
  evaluateExpression,
  expressionFunctions,
  type ExpressionFunction,
  type ExpressionValue,
} from './expression-model';
import './rich-editor.css';
export function ExpressionEditor({
  id,
  value,
  onChange,
  variables = {},
  variableNames = Object.keys(variables),
  functions = {},
  locale = 'en',
  disabled,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  variables?: Readonly<Record<string, unknown>>;
  variableNames?: readonly string[];
  functions?: Readonly<Record<string, ExpressionFunction>>;
  locale?: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b),
    uid = useId(),
    input = useRef<HTMLInputElement>(null),
    [selection, setSelection] = useState<[number, number]>([
      value.length,
      value.length,
    ]);
  let result: ExpressionValue | undefined,
    error = '';
  if (value.trim())
    try {
      result = evaluateExpression(value, variables, functions);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  function insert(token: string, fn = false) {
    const [a, b] = selection.map((n) => Math.min(n, value.length)),
      start = a!,
      end = b!,
      insertion = fn ? `${token}()` : token;
    onChange(value.slice(0, start) + insertion + value.slice(end));
    const caret = start + insertion.length - (fn ? 1 : 0);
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
          id={id ?? uid}
          value={value}
          dir="ltr"
          disabled={disabled}
          placeholder="ROUND(1.25, 1)"
          aria-invalid={invalid || !!error}
          aria-describedby={`${uid}-result`}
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
          value={[]}
          placeholder={t('درج تابع', 'Insert function')}
          options={[...expressionFunctions, ...Object.keys(functions)].map(
            (name) => ({ value: name, label: name }),
          )}
          onChange={(v) => {
            if (v[0]) insert(v[0], true);
          }}
        />
        {variableNames.length > 0 && (
          <SearchSelect
            locale={locale}
            disabled={disabled}
            value={[]}
            placeholder={t('درج متغیر', 'Insert variable')}
            options={variableNames.map((name) => ({
              value: name,
              label: name,
            }))}
            onChange={(v) => {
              if (v[0]) insert(v[0]);
            }}
          />
        )}
        <Button
          size="sm"
          variant="ghost"
          type="button"
          disabled={disabled || !value}
          onClick={() => onChange('')}
        >
          {t('پاک‌کردن', 'Clear')}
        </Button>
      </div>
      <div id={`${uid}-result`}>
        {error ? (
          <small role="alert" className="tpl-error">
            {t('عبارت نامعتبر:', 'Invalid expression:')} <bdi>{error}</bdi>
          </small>
        ) : result !== undefined ? (
          <output>
            {t('نتیجه:', 'Result:')} <bdi>{JSON.stringify(result)}</bdi>
          </output>
        ) : (
          <small>
            {t(
              'عبارت را با عملگرها، توابع و متغیرهای مجاز وارد کنید.',
              'Enter an expression using operators, functions and allowed variables.',
            )}
          </small>
        )}
      </div>
    </div>
  );
}
