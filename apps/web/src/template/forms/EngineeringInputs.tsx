import { useId, useState, type ComponentProps } from 'react';
import { Clipboard, Minus, Plus, RotateCw } from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { SelectField } from '../ui/SelectField';
import { useConfirm } from '../ui/ConfirmProvider';
import { NumericInput } from './controls';
import { asciiDigits } from './model';
import {
  parseCIDR,
  parseIPRange,
  formatMAC,
  finiteDraft,
  matrixValue,
  resizeMatrix,
  transposeMatrix,
  rationalValue,
  normalizeEmail,
  normalizeWebURL,
  dimensionScales,
  convertDimensions,
  matrixEditorLimit,
  type Dimensions,
  type IPRange,
  type MACFormat,
  type NumberMatrix,
  type NumberVector,
  type Rational,
} from './engineering-model';
import './engineering-inputs.css';
type Common = {
  id?: string;
  locale?: string;
  disabled?: boolean;
  invalid?: boolean;
  label?: string;
};
const translate = (locale: string) => (fa: string, en: string) =>
  locale.startsWith('fa') ? fa : en;
type TextProps = Common & {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
};
export function CIDRInput({
  value,
  onChange,
  id,
  locale = 'en',
  disabled,
  invalid,
  label,
}: TextProps) {
  const t = translate(locale),
    parsed = parseCIDR(value);
  return (
    <div className="eng-input">
      <Input
        id={id}
        dir="ltr"
        aria-label={label ?? 'CIDR'}
        placeholder="192.0.2.0/24 · 2001:db8::/32"
        value={value}
        disabled={disabled}
        aria-invalid={invalid || (!!value && !parsed)}
        onChange={(e) => onChange(e.target.value)}
      />
      {parsed ? (
        <div className="eng-summary">
          <span>
            {t('ابتدای شبکه', 'Network')}
            <bdi>{parsed.network}</bdi>
          </span>
          <span>
            {t('آخرین آدرس', 'Last address')}
            <bdi>{parsed.last}</bdi>
          </span>
          <span>
            {t('تعداد آدرس‌ها', 'Address count')}
            <bdi>
              {new Intl.NumberFormat(locale).format(BigInt(parsed.count))}
            </bdi>
          </span>
          {parsed.hostBitsSet && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => onChange(parsed.canonical)}
            >
              {t('نرمال‌سازی شبکه', 'Normalize network')}
            </Button>
          )}
        </div>
      ) : (
        value && (
          <small className="tpl-error" role="status">
            {t(
              'نشانی و طول پیشوند معتبر وارد کنید.',
              'Enter a valid address and prefix length.',
            )}
          </small>
        )
      )}
    </div>
  );
}
export function IPRangeInput({
  value,
  onChange,
  id,
  locale = 'en',
  disabled,
  invalid,
  label,
}: Common & { value: IPRange; onChange: (v: IPRange) => void }) {
  const uid = useId(),
    base = id ?? uid,
    t = translate(locale),
    parsed = parseIPRange(value);
  return (
    <div
      className="eng-input"
      role="group"
      aria-label={label ?? t('محدوده IP', 'IP range')}
    >
      <div className="eng-pair">
        <label htmlFor={base}>
          {t('شروع', 'Start')}
          <Input
            id={base}
            dir="ltr"
            disabled={disabled}
            value={value.start}
            placeholder="192.0.2.1"
            onChange={(e) => onChange({ ...value, start: e.target.value })}
            aria-invalid={invalid || (!!value.start && !!value.end && !parsed)}
          />
        </label>
        <label htmlFor={`${base}-end`}>
          {t('پایان', 'End')}
          <Input
            id={`${base}-end`}
            dir="ltr"
            disabled={disabled}
            value={value.end}
            placeholder="192.0.2.255"
            onChange={(e) => onChange({ ...value, end: e.target.value })}
            aria-invalid={invalid || (!!value.start && !!value.end && !parsed)}
          />
        </label>
      </div>
      {parsed ? (
        <small role="status">
          {t('تعداد آدرس‌ها:', 'Address count:')}{' '}
          <bdi>
            {new Intl.NumberFormat(locale).format(BigInt(parsed.count))}
          </bdi>
        </small>
      ) : (
        (value.start || value.end) && (
          <small className="tpl-error" role="status">
            {t(
              'دو نشانی هم‌خانواده با ترتیب معتبر وارد کنید.',
              'Enter two ordered addresses of the same family.',
            )}
          </small>
        )
      )}
    </div>
  );
}
export function FormattedMACInput({
  value,
  onChange,
  id,
  locale = 'en',
  disabled,
  invalid,
  label,
}: TextProps) {
  const [format, setFormat] = useState<MACFormat>('colon'),
    [uppercase, setUppercase] = useState(false),
    t = translate(locale),
    normalized = formatMAC(value, format, uppercase);
  return (
    <div className="eng-input">
      <div className="eng-pair">
        <Input
          id={id}
          dir="ltr"
          aria-label={label ?? 'MAC'}
          value={value}
          placeholder="00:11:22:33:44:55"
          disabled={disabled}
          aria-invalid={invalid || (!!value && !normalized)}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => {
            if (normalized) onChange(normalized);
          }}
        />
        <SelectField
          label={t('قالب MAC', 'MAC format')}
          value={format}
          disabled={disabled}
          options={[
            { value: 'colon', label: '00:11:22:33:44:55' },
            { value: 'hyphen', label: '00-11-22-33-44-55' },
            { value: 'dot', label: '0011.2233.4455' },
            { value: 'plain', label: '001122334455' },
          ]}
          onChange={(v) => {
            const f = v as MACFormat;
            setFormat(f);
            const next = formatMAC(value, f, uppercase);
            if (next) onChange(next);
          }}
        />
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-pressed={uppercase}
        disabled={disabled}
        onClick={() => {
          setUppercase(!uppercase);
          const next = formatMAC(value, format, !uppercase);
          if (next) onChange(next);
        }}
      >
        {uppercase ? 'ABC' : 'abc'}
      </Button>
    </div>
  );
}
export function MatrixInput({
  value,
  onChange,
  id,
  locale = 'en',
  disabled,
  invalid,
  label,
  rows,
  columns,
  maxRows = matrixEditorLimit,
  maxColumns = matrixEditorLimit,
}: Common & {
  value: NumberMatrix;
  onChange: (v: NumberMatrix) => void;
  rows?: number;
  columns?: number;
  maxRows?: number;
  maxColumns?: number;
}) {
  const uid = useId(),
    base = id ?? uid,
    t = translate(locale),
    confirm = useConfirm();
  const height = rows ?? Math.max(1, value.length || 2),
    width = columns ?? Math.max(1, value[0]?.length || 2);
  if (
    !Number.isSafeInteger(height) ||
    !Number.isSafeInteger(width) ||
    height < 1 ||
    width < 1 ||
    height > maxRows ||
    width > maxColumns ||
    value.some((line) => !Array.isArray(line)) ||
    value.length > height ||
    value.some((line) => line.length > width)
  )
    return (
      <div role="alert" className="tpl-error">
        {t(
          'ابعاد ماتریس با محدوده ویرایشگر سازگار نیست.',
          'Matrix dimensions do not fit this editor.',
        )}
      </div>
    );
  const matrix = resizeMatrix(value, height, width);
  const changeShape = async (r: number, c: number) => {
    if (r < 1 || c < 1 || r > maxRows || c > maxColumns) return;
    if (
      matrix.some((line, y) =>
        line.some(
          (cell, x) => (y >= r || x >= c) && cell !== null && cell !== '',
        ),
      ) &&
      !(await confirm({
        title: t('کوچک کردن ماتریس', 'Shrink matrix'),
        description: t(
          'مقادیر خارج از محدوده حذف می‌شوند.',
          'Values outside the new dimensions will be removed.',
        ),
        destructive: true,
      }))
    )
      return;
    onChange(resizeMatrix(matrix, r, c));
  };
  const update = (r: number, c: number, raw: string) => {
    const next = matrix.map((line) => [...line]);
    next[r]![c] = raw === '' ? null : raw;
    onChange(next);
  };
  const valid = matrixValue(value, rows, columns);
  return (
    <div
      className="eng-input"
      role="group"
      aria-label={label ?? t('ماتریس', 'Matrix')}
    >
      <div className="eng-toolbar">
        <bdi>
          {height} × {width}
        </bdi>
        {rows === undefined && (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled || height >= maxRows}
              onClick={() => void changeShape(height + 1, width)}
            >
              <Plus size={14} />
              {t('ردیف', 'Row')}
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={disabled || height <= 1}
              aria-label={t('حذف آخرین ردیف', 'Remove last row')}
              onClick={() => void changeShape(height - 1, width)}
            >
              <Minus size={14} />
            </Button>
          </>
        )}
        {columns === undefined && (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled || width >= maxColumns}
              onClick={() => void changeShape(height, width + 1)}
            >
              <Plus size={14} />
              {t('ستون', 'Column')}
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={disabled || width <= 1}
              aria-label={t('حذف آخرین ستون', 'Remove last column')}
              onClick={() => void changeShape(height, width - 1)}
            >
              <Minus size={14} />
            </Button>
          </>
        )}
        {rows === undefined && columns === undefined && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled || width > maxRows || height > maxColumns}
            onClick={() => onChange(transposeMatrix(matrix))}
          >
            <RotateCw size={14} />
            {t('ترانهاده', 'Transpose')}
          </Button>
        )}
      </div>
      <div className="eng-matrix-scroll" dir="ltr">
        <table className="eng-matrix">
          <thead>
            <tr>
              <th scope="col">#</th>
              {Array.from({ length: width }, (_, c) => (
                <th key={c} scope="col">
                  {c + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.map((line, r) => (
              <tr key={r}>
                <th scope="row">{r + 1}</th>
                {line.map((cell, c) => (
                  <td key={c}>
                    <Input
                      id={r === 0 && c === 0 ? base : `${base}-${r}-${c}`}
                      aria-label={`${t('ردیف', 'Row')} ${r + 1}, ${t('ستون', 'Column')} ${c + 1}`}
                      inputMode="decimal"
                      dir="ltr"
                      disabled={disabled}
                      value={cell ?? ''}
                      aria-invalid={
                        invalid ||
                        (cell !== null && finiteDraft(cell) === undefined)
                      }
                      onChange={(e) => update(r, c, e.target.value)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {value.length > 0 && !valid && (
        <small className="tpl-error" role="status">
          {t(
            'همه خانه‌ها باید عدد معتبر داشته باشند.',
            'Every cell must contain a valid number.',
          )}
        </small>
      )}
    </div>
  );
}
export function VectorInput({
  value,
  onChange,
  length,
  ...props
}: Common & {
  value: NumberVector;
  onChange: (v: NumberVector) => void;
  length?: number;
}) {
  return (
    <MatrixInput
      {...props}
      rows={1}
      columns={length}
      value={value.length ? [value] : []}
      onChange={(v) => onChange(v[0] ?? [])}
    />
  );
}
export function RationalInput({
  value,
  onChange,
  id,
  locale = 'en',
  disabled,
  invalid,
  label,
  ratio = false,
}: Common & {
  value: Rational;
  onChange: (v: Rational) => void;
  ratio?: boolean;
}) {
  const uid = useId(),
    base = id ?? uid,
    t = translate(locale),
    reduced = rationalValue(value),
    notEmpty = !!(value.numerator || value.denominator);
  return (
    <div
      className="eng-input"
      role="group"
      aria-label={label ?? (ratio ? t('نسبت', 'Ratio') : t('کسر', 'Fraction'))}
    >
      <div className="eng-rational" dir="ltr">
        <Input
          id={base}
          aria-label={t('صورت', 'Numerator')}
          inputMode="numeric"
          value={value.numerator}
          disabled={disabled}
          aria-invalid={invalid || (notEmpty && !reduced)}
          onChange={(e) =>
            onChange({ ...value, numerator: asciiDigits(e.target.value) })
          }
        />
        <span>{ratio ? ':' : '/'}</span>
        <Input
          aria-label={t('مخرج', 'Denominator')}
          inputMode="numeric"
          value={value.denominator}
          disabled={disabled}
          aria-invalid={invalid || (notEmpty && !reduced)}
          onChange={(e) =>
            onChange({ ...value, denominator: asciiDigits(e.target.value) })
          }
        />
      </div>
      <div className="eng-toolbar">
        {reduced ? (
          <>
            <bdi>
              {reduced.numerator}
              {ratio ? ':' : ' / '}
              {reduced.denominator}
            </bdi>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => onChange(reduced)}
            >
              {t('ساده‌سازی', 'Reduce')}
            </Button>
          </>
        ) : (
          notEmpty && (
            <small className="tpl-error" role="status">
              {t(
                'دو عدد صحیح با مخرج غیرصفر وارد کنید.',
                'Enter two integers with a nonzero denominator.',
              )}
            </small>
          )
        )}
      </div>
    </div>
  );
}
export function ValidatedTextInput({
  kind,
  value,
  onChange,
  id,
  locale = 'en',
  disabled,
  invalid,
  label,
  placeholder,
}: TextProps & { kind: 'email' | 'url' }) {
  const normalize = kind === 'email' ? normalizeEmail : normalizeWebURL,
    t = translate(locale),
    normalized = normalize(value);
  return (
    <div className="eng-input">
      <Input
        id={id}
        dir="ltr"
        type={kind}
        aria-label={label ?? kind}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        aria-invalid={invalid || (!!value && !normalized)}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          if (normalized) onChange(normalized);
        }}
      />
      {value && !normalized && (
        <small className="tpl-error" role="status">
          {kind === 'email'
            ? t('نشانی ایمیل معتبر نیست.', 'Invalid email address.')
            : t(
                'نشانی HTTP یا HTTPS معتبر وارد کنید.',
                'Enter a valid HTTP or HTTPS URL.',
              )}
        </small>
      )}
    </div>
  );
}
export function ClipboardInput({
  value,
  onChange,
  validate,
  locale = 'en',
  ...props
}: Omit<ComponentProps<typeof Input>, 'value' | 'onChange'> & {
  value: string;
  onChange: (v: string) => void;
  validate?: (v: string) => boolean;
  locale?: string;
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    t = translate(locale);
  return (
    <div className="eng-input">
      <div className="tpl-input-group">
        <Input
          {...props}
          value={value}
          onChange={(e) => {
            setError('');
            onChange(e.target.value);
          }}
        />
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={props.disabled || props.readOnly || busy}
          aria-label={t('چسباندن از کلیپ‌بورد', 'Paste from clipboard')}
          onClick={async () => {
            setError('');
            setBusy(true);
            try {
              const text = await navigator.clipboard.readText();
              if (validate && !validate(text))
                throw new Error(
                  t(
                    'محتوای کلیپ‌بورد معتبر نیست.',
                    'Clipboard contents are invalid.',
                  ),
                );
              onChange(text);
            } catch (e) {
              setError(
                e instanceof Error
                  ? e.message
                  : t(
                      'خواندن کلیپ‌بورد ناموفق بود.',
                      'Could not read clipboard.',
                    ),
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <Clipboard size={16} />
        </Button>
      </div>
      {error && (
        <small role="alert" className="tpl-error">
          {error}
        </small>
      )}
    </div>
  );
}
export function DimensionInput({
  value,
  onChange,
  locale = 'en',
  disabled,
  id,
  label,
  invalid,
}: Common & { value: Dimensions; onChange: (v: Dimensions) => void }) {
  const uid = useId(),
    t = translate(locale),
    base = id ?? uid,
    scales = dimensionScales;
  const keys =
    value.depth === undefined
      ? (['width', 'height'] as const)
      : (['width', 'height', 'depth'] as const);
  const labels = {
    width: t('عرض', 'Width'),
    height: t('ارتفاع', 'Height'),
    depth: t('عمق', 'Depth'),
  };
  return (
    <div
      role="group"
      aria-label={label ?? t('ابعاد', 'Dimensions')}
      className="eng-input"
    >
      <div className="eng-pair">
        {keys.map((key, i) => (
          <label key={key}>
            {labels[key]}
            <NumericInput
              id={i === 0 ? base : `${base}-${key}`}
              locale={locale}
              disabled={disabled}
              aria-invalid={
                invalid ||
                (typeof value[key] === 'number' && Number(value[key]) <= 0)
              }
              min={0}
              value={value[key] ?? undefined}
              onChange={(v) => onChange({ ...value, [key]: v ?? null })}
              onInvalid={(v) => onChange({ ...value, [key]: v })}
            />
          </label>
        ))}
      </div>
      <SelectField
        label={t('واحد طول', 'Length unit')}
        value={value.unit}
        disabled={
          disabled ||
          keys.some(
            (k) =>
              value[k] !== null &&
              value[k] !== '' &&
              finiteDraft(value[k]) === undefined,
          )
        }
        options={Object.keys(scales).map((unit) => ({
          value: unit,
          label: unit,
        }))}
        onChange={(unit) => {
          const next = convertDimensions(value, unit);
          if (next) onChange(next);
        }}
      />
    </div>
  );
}
