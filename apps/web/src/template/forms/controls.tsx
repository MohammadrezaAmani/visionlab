import { ImageGallery } from './ImageGallery';
import { ImageEditButton } from './ImageEditButton';
import { FileInspector } from './FileInspector';
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from '@/template/shadcn/input-otp';
import {
  generatePassword,
  passwordChecks,
  normalizeOtp,
  type PasswordPolicy,
} from './password-model';
import { ActionButton } from '@/template/ui/action-button';
import { CalendarPicker } from './CalendarPicker';
import { Slider } from '@/template/shadcn/slider';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import {
  UploadCloud,
  X,
  Plus,
  Minus,
  Eye,
  EyeOff,
  Monitor,
} from 'lucide-react';
import { Button } from '@/template/ui/Button';
import { Input } from '@/template/ui/Input';
import { parseDecimal, validateFiles } from './model';
export type { Option } from './select-model';
export { SearchSelect } from './SearchSelect';
const msg = (locale: string, fa: string, en: string) =>
  locale.startsWith('fa') ? fa : en;
export function NumericInput({
  value,
  onChange,
  onInvalid,
  locale = 'en',
  integer = false,
  unit,
  min,
  max,
  step = 1,
  ...props
}: Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'onInvalid' | 'min' | 'max' | 'step'
> & {
  value: number | string | undefined;
  onChange: (v: number | undefined) => void;
  onInvalid?: (raw: string) => void;
  locale?: string;
  integer?: boolean;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
}) {
  const [draft, setDraft] = useState(value === undefined ? '' : String(value));
  const [focused, setFocused] = useState(false);
  const [invalid, setInvalid] = useState(typeof value === 'string');
  useEffect(() => {
    if (!focused) {
      setDraft(value === undefined ? '' : String(value));
      setInvalid(typeof value === 'string');
    }
  }, [value, focused]);
  const valid = (n: number | undefined) =>
    n !== undefined &&
    (!integer || Number.isInteger(n)) &&
    (min === undefined || n >= min) &&
    (max === undefined || n <= max);
  const commit = (raw: string) => {
    setDraft(raw);
    const n = parseDecimal(raw);
    setInvalid(raw.trim() !== '' && !valid(n));
    if (valid(n)) onChange(n);
    else if (raw.trim() && onInvalid) onInvalid(raw);
    else onChange(undefined);
  };
  const adjust = (delta: number) => {
    let next = (typeof value === 'number' ? value : 0) + delta;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    commit(String(Number(next.toPrecision(15))));
  };
  return (
    <div className="tpl-input-group">
      <Input
        {...props}
        dir="ltr"
        inputMode={integer ? 'numeric' : 'decimal'}
        value={draft}
        aria-invalid={invalid || props['aria-invalid']}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        onChange={(e) => commit(e.target.value)}
      />
      {unit && <span>{unit}</span>}
      <ActionButton
        type="button"
        disabled={
          props.disabled ||
          (max !== undefined && typeof value === 'number' && value >= max)
        }
        aria-label={msg(locale, 'افزایش', 'Increase')}
        onClick={() => adjust(step)}
      >
        <Plus size={15} />
      </ActionButton>
      <ActionButton
        type="button"
        disabled={
          props.disabled ||
          (min !== undefined && typeof value === 'number' && value <= min)
        }
        aria-label={msg(locale, 'کاهش', 'Decrease')}
        onClick={() => adjust(-step)}
      >
        <Minus size={15} />
      </ActionButton>
    </div>
  );
}
export function PasswordInput({
  locale = 'en',
  policy,
  showStrength = false,
  showGenerator = false,
  onValueChange,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  locale?: string;
  policy?: PasswordPolicy;
  showStrength?: boolean;
  showGenerator?: boolean;
  onValueChange?: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false),
    [error, setError] = useState('');
  const t = (fa: string, en: string) => msg(locale, fa, en),
    value = typeof props.value === 'string' ? props.value : '';
  const effective = policy ?? {
    minLength: 12,
    requireLower: true,
    requireUpper: true,
    requireDigit: true,
    requireSymbol: true,
  };
  const checks = passwordChecks(value, effective);
  const labels = {
    length: t('طول مجاز', 'Allowed length'),
    lower: t('حرف کوچک', 'Lowercase letter'),
    upper: t('حرف بزرگ', 'Uppercase letter'),
    digit: t('عدد', 'Digit'),
    symbol: t('نماد', 'Symbol'),
  };
  const active = (Object.keys(checks) as (keyof typeof checks)[]).filter(
    (key) =>
      key === 'length' ||
      (key === 'lower' && effective.requireLower) ||
      (key === 'upper' && effective.requireUpper) ||
      (key === 'digit' && effective.requireDigit) ||
      (key === 'symbol' && effective.requireSymbol),
  );
  const count = active.filter((key) => checks[key]).length;
  return (
    <div className="ds-password">
      <div className="tpl-input-group">
        <Input
          {...props}
          type={visible ? 'text' : 'password'}
          onChange={(e) => {
            props.onChange?.(e);
            onValueChange?.(e.target.value);
          }}
        />
        <ActionButton
          type="button"
          disabled={props.disabled}
          aria-label={
            visible
              ? t('پنهان‌کردن رمز', 'Hide password')
              : t('نمایش رمز', 'Show password')
          }
          aria-pressed={visible}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </ActionButton>
      </div>
      {showStrength && value && (
        <div className="ds-password-rules">
          <div
            className="ds-password-meter"
            role="meter"
            aria-label={t('معیارهای رمز', 'Password policy checks')}
            aria-valuemin={0}
            aria-valuemax={active.length}
            aria-valuenow={count}
          >
            {active.map((key, i) => (
              <span key={key} data-passed={i < count} />
            ))}
          </div>
          <div className="ds-password-checks">
            {active.map((key) => (
              <span key={key} data-passed={checks[key]}>
                {checks[key] ? '✓' : '○'} {labels[key]}
              </span>
            ))}
          </div>
        </div>
      )}
      {showGenerator && onValueChange && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={props.disabled || props.readOnly}
          onClick={() => {
            setError('');
            try {
              const min = effective.minLength ?? 12,
                max = effective.maxLength ?? Infinity;
              onValueChange(
                generatePassword(Math.min(max, Math.max(min, 20)), effective),
              );
            } catch (e) {
              setError(e instanceof Error ? e.message : String(e));
            }
          }}
        >
          {t('ساخت رمز تصادفی', 'Generate password')}
        </Button>
      )}
      {error && (
        <small role="alert" className="tpl-error">
          {error}
        </small>
      )}
    </div>
  );
}

export function TagInput({
  value,
  onChange,
  disabled,
  locale = 'en',
  id,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  disabled?: boolean;
  locale?: string;
  id?: string;
}) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const next = draft.trim();
    if (next && !value.includes(next)) onChange([...value, next]);
    setDraft('');
  };
  return (
    <div>
      <div className="tpl-input-group">
        <Input
          id={id}
          disabled={disabled}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <ActionButton
          type="button"
          disabled={disabled || !draft.trim()}
          onClick={add}
          aria-label={msg(locale, 'افزودن', 'Add')}
        >
          <Plus size={16} />
        </ActionButton>
      </div>
      <div className="tpl-tags">
        {value.map((tag) => (
          <span key={tag}>
            {tag}
            <ActionButton
              type="button"
              disabled={disabled}
              onClick={() => onChange(value.filter((v) => v !== tag))}
              aria-label={`${msg(locale, 'حذف', 'Remove')} ${tag}`}
            >
              <X size={13} />
            </ActionButton>
          </span>
        ))}
      </div>
    </div>
  );
}
export function FileDropzone({
  value,
  onChange,
  accept,
  maxBytes,
  maxCount,
  multiple = false,
  directory = false,
  capture,
  disabled,
  id,
  locale = 'en',
  view = 'list',
}: {
  value: File[];
  onChange: (files: File[]) => void;
  accept?: string;
  maxBytes?: number;
  maxCount?: number;
  multiple?: boolean;
  directory?: boolean;
  capture?: 'user' | 'environment';
  view?: 'list' | 'gallery';
  disabled?: boolean;
  id?: string;
  locale?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [drag, setDrag] = useState(false);
  const latestFiles = useRef(value);
  latestFiles.current = value;
  const latestPolicy = useRef({
    disabled,
    accept,
    maxBytes,
    maxCount,
    multiple,
    directory,
    onChange,
  });
  latestPolicy.current = {
    disabled,
    accept,
    maxBytes,
    maxCount,
    multiple,
    directory,
    onChange,
  };
  function replaceImage(original: File, edited: File, originalIndex: number) {
    const policy = latestPolicy.current;
    const current = latestFiles.current;
    if (policy.disabled || !current.includes(original))
      throw new Error(
        msg(
          locale,
          'فایل اصلی دیگر قابل ویرایش نیست.',
          'Original file is no longer editable.',
        ),
      );
    const matches = current.flatMap((item, i) =>
      item === original ? [i] : [],
    );
    const index =
      current[originalIndex] === original
        ? originalIndex
        : matches.length === 1
          ? matches[0]!
          : -1;
    if (index < 0)
      throw new Error(
        msg(
          locale,
          'موقعیت فایل اصلی تغییر کرده است.',
          'Original file position has changed.',
        ),
      );
    const next = current.map((item, i) => (i === index ? edited : item));
    const failures = validateFiles(next, {
      accept: policy.accept,
      maxBytes: policy.maxBytes,
      maxCount: policy.multiple || policy.directory ? policy.maxCount : 1,
    });
    if (failures.length) throw new Error(failures.join(' · '));
    policy.onChange(next);
  }
  function add(files: File[]) {
    if (disabled) return;
    const next = multiple || directory ? [...value, ...files] : files;
    const failures = validateFiles(next, {
      accept,
      maxBytes,
      maxCount: multiple || directory ? maxCount : 1,
    });
    setErrors(failures);
    if (!failures.length) onChange(next);
  }
  const fileActions = (f: File, i: number) => (
    <>
      <FileInspector file={f} locale={locale} />
      {!directory &&
        (/^(image\/(png|jpeg|webp))$/i.test(f.type) ||
          /\.(png|jpe?g|webp)$/i.test(f.name)) && (
          <ImageEditButton
            file={f}
            locale={locale}
            disabled={disabled}
            onApply={(edited) => replaceImage(f, edited, i)}
          />
        )}
      <ActionButton
        type="button"
        disabled={disabled}
        onClick={() => onChange(value.filter((_, j) => i !== j))}
        aria-label={`${msg(locale, 'حذف', 'Remove')} ${f.name}`}
      >
        <X size={16} />
      </ActionButton>
    </>
  );
  return (
    <div>
      <div
        className="tpl-dropzone"
        data-drag={drag}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (directory) {
            setErrors([
              msg(
                locale,
                'پوشه را با دکمه انتخاب کنید.',
                'Use the picker to select a directory.',
              ),
            ]);
            return;
          }
          add(Array.from(e.dataTransfer.files));
        }}
      >
        <UploadCloud size={26} />
        <strong>
          {msg(locale, 'فایل را اینجا رها کنید', 'Drop files here')}
        </strong>
        <small>{accept ?? msg(locale, 'انواع فایل', 'Any file type')}</small>
        <Button
          id={id}
          type="button"
          disabled={disabled}
          variant="outline"
          onClick={() => input.current?.click()}
        >
          {directory
            ? msg(locale, 'انتخاب پوشه', 'Choose directory')
            : msg(locale, 'انتخاب فایل', 'Choose files')}
        </Button>
        <input
          ref={input}
          hidden
          type="file"
          accept={accept}
          capture={capture}
          multiple={multiple || directory}
          {...(directory ? { webkitdirectory: '' } : {})}
          onChange={(e) => {
            add(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
      </div>
      {errors.length > 0 && (
        <div role="alert" className="tpl-error">
          {errors.join(' · ')}
        </div>
      )}
      {view === 'gallery' && !directory ? (
        <ImageGallery
          files={value}
          locale={locale}
          renderActions={fileActions}
        />
      ) : (
        <div className="tpl-files">
          {value.map((f, i) => (
            <div key={`${f.name}-${i}`}>
              <span>
                {f.webkitRelativePath || f.name}
                <small>
                  {new Intl.NumberFormat(locale, {
                    maximumFractionDigits: 1,
                  }).format(f.size / 1024) + ' KiB'}
                </small>
              </span>
              <div className="tpl-row">{fileActions(f, i)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
export function DateRangeInput({
  value,
  onChange,
  id,
  disabled,
  locale = 'en',
}: {
  value: {
    start: string;
    end: string;
  };
  onChange: (v: { start: string; end: string }) => void;
  id?: string;
  disabled?: boolean;
  locale?: string;
}) {
  return (
    <div className="tpl-two">
      <label>
        {msg(locale, 'از', 'From')}
        <CalendarPicker
          id={id}
          locale={locale}
          value={value.start ? [value.start] : []}
          max={value.end || undefined}
          disabled={disabled}
          onChange={(dates) => onChange({ ...value, start: dates[0] ?? '' })}
        />
      </label>
      <label>
        {msg(locale, 'تا', 'To')}
        <CalendarPicker
          locale={locale}
          value={value.end ? [value.end] : []}
          min={value.start || undefined}
          disabled={disabled}
          onChange={(dates) => onChange({ ...value, end: dates[0] ?? '' })}
        />
      </label>
    </div>
  );
}
export { ColorPicker as ColorInput } from './ColorPicker';
export function RangeInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  locale = 'en',
  disabled,
  id,
}: {
  value: [number, number];
  onChange: (v: [number, number]) => void;
  min: number;
  max: number;
  step?: number;
  locale?: string;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <div className="tpl-range">
      <div className="tpl-two">
        <label>
          {msg(locale, 'حداقل', 'Minimum')}
          <Slider
            id={id}
            aria-label={msg(locale, 'حداقل', 'Minimum')}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            value={[value[0]]}
            onValueChange={(v) => {
              if (v[0] !== undefined)
                onChange([Math.min(v[0], value[1]), value[1]]);
            }}
          />
          <output>{value[0]}</output>
        </label>
        <label>
          {msg(locale, 'حداکثر', 'Maximum')}
          <Slider
            aria-label={msg(locale, 'حداکثر', 'Maximum')}
            min={min}
            max={max}
            step={step}
            disabled={disabled}
            value={[value[1]]}
            onValueChange={(v) => {
              if (v[0] !== undefined)
                onChange([value[0], Math.max(v[0], value[0])]);
            }}
          />
          <output>{value[1]}</output>
        </label>
      </div>
    </div>
  );
}
export function ScreenCaptureInput({
  onChange,
  locale = 'en',
  disabled,
}: {
  onChange: (file: File) => void;
  locale?: string;
  disabled?: boolean;
}) {
  const [recording, setRecording] = useState(false),
    [error, setError] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recorder.current?.state === 'recording') recorder.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  async function start() {
    setError('');
    try {
      if (!navigator.mediaDevices?.getDisplayMedia || !window.MediaRecorder)
        throw new Error(
          msg(
            locale,
            'ضبط صفحه در این مرورگر پشتیبانی نمی‌شود.',
            'Screen capture is not supported.',
          ),
        );
      const s = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      if (!mounted.current) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = s;
      const r = new MediaRecorder(s);
      recorder.current = r;
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      r.onstop = () => {
        s.getTracks().forEach((t) => t.stop());
        if (mounted.current) {
          setRecording(false);
          const type = r.mimeType || chunks[0]?.type || 'video/webm';
          if (chunks.length)
            onChange(
              new File(
                chunks,
                `screen-${Date.now()}.${type.includes('mp4') ? 'mp4' : 'webm'}`,
                { type },
              ),
            );
        }
      };
      r.onerror = () => {
        s.getTracks().forEach((t) => t.stop());
        if (mounted.current) {
          setError(msg(locale, 'ضبط ناموفق بود', 'Recording failed'));
          setRecording(false);
        }
      };
      s.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (r.state === 'recording') r.stop();
      });
      r.start(1000);
      setRecording(true);
    } catch (e) {
      stream.current?.getTracks().forEach((t) => t.stop());
      setError(String(e));
    }
  }
  return (
    <div>
      <Button
        type="button"
        variant="outline"
        disabled={disabled && !recording}
        onClick={() => (recording ? recorder.current?.stop() : void start())}
      >
        <Monitor size={16} />
        {recording
          ? msg(locale, 'پایان ضبط', 'Stop recording')
          : msg(locale, 'ضبط صفحه', 'Record screen')}
      </Button>
      {error && <div role="alert">{error}</div>}
    </div>
  );
}
export function OtpInput({
  length = 6,
  value,
  onChange,
  id,
  disabled,
  invalid = false,
  locale = 'en',
}: {
  length?: number;
  value: string;
  onChange: (v: string) => void;
  id?: string;
  disabled?: boolean;
  invalid?: boolean;
  locale?: string;
}) {
  const size = Number.isSafeInteger(length) && length > 0 ? length : 6;
  return (
    <div dir="ltr" className="ds-otp">
      <InputOTP
        id={id}
        maxLength={size}
        disabled={disabled}
        aria-invalid={invalid}
        aria-label={msg(locale, 'کد یک‌بارمصرف', 'One-time code')}
        inputMode="numeric"
        autoComplete="one-time-code"
        value={normalizeOtp(value, size)}
        pasteTransformer={(raw) => normalizeOtp(raw, size)}
        onChange={(raw) => onChange(normalizeOtp(raw, size))}
      >
        <InputOTPGroup>
          {Array.from({ length: size }, (_, index) => (
            <InputOTPSlot key={index} index={index} />
          ))}
        </InputOTPGroup>
      </InputOTP>
    </div>
  );
}

export function KeyValueInput({
  value,
  onChange,
  disabled,
  locale = 'en',
}: {
  value: {
    key: string;
    value: string;
  }[];
  onChange: (
    v: {
      key: string;
      value: string;
    }[],
  ) => void;
  disabled?: boolean;
  locale?: string;
}) {
  return (
    <div className="tpl-repeater">
      {value.map((row, i) => (
        <div key={i} className="tpl-row">
          <Input
            aria-label={`${msg(locale, 'کلید', 'Key')} ${i + 1}`}
            value={row.key}
            disabled={disabled}
            onChange={(e) =>
              onChange(
                value.map((v, j) =>
                  j === i ? { ...v, key: e.target.value } : v,
                ),
              )
            }
          />
          <Input
            aria-label={`${msg(locale, 'مقدار', 'Value')} ${i + 1}`}
            value={row.value}
            disabled={disabled}
            onChange={(e) =>
              onChange(
                value.map((v, j) =>
                  j === i ? { ...v, value: e.target.value } : v,
                ),
              )
            }
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={disabled}
            aria-label={msg(locale, 'حذف', 'Remove')}
            onClick={() => onChange(value.filter((_, j) => j !== i))}
          >
            <X size={16} />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => onChange([...value, { key: '', value: '' }])}
      >
        <Plus size={16} />
        {msg(locale, 'افزودن ردیف', 'Add row')}
      </Button>
    </div>
  );
}
export function FieldFrame({
  label,
  description,
  error,
  required,
  children,
  id,
}: {
  label: string;
  description?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  id?: string;
}) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <div className="tpl-field" data-invalid={!!error}>
      <label htmlFor={fieldId}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {description && <small id={`${fieldId}-hint`}>{description}</small>}
      {children}
      {error && (
        <small className="tpl-error" role="alert" id={`${fieldId}-error`}>
          {error}
        </small>
      )}
    </div>
  );
}
