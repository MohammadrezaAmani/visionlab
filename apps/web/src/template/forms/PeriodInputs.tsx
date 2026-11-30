import { CalendarPicker } from './CalendarPicker';
import { TemporalInput } from './TemporalInput';
import { Button } from '../ui/Button';
import { periodFor, validTimeRange, type DatePeriod } from './date-period';
import {
  dateStamp,
  addDays,
  parseStamp,
  type DisplayCalendar,
} from './calendar-model';
function today() {
  const d = new Date();
  return `${d.getFullYear().toString().padStart(4, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function DatePeriodPicker({
  value,
  onChange,
  kind,
  calendar,
  locale = 'en',
  disabled,
  id,
}: {
  value: DatePeriod | null;
  onChange: (v: DatePeriod | null) => void;
  kind: 'week' | 'month' | 'quarter' | 'year';
  calendar?: DisplayCalendar;
  locale?: string;
  disabled?: boolean;
  id?: string;
}) {
  const fa = locale.startsWith('fa'),
    cal = calendar ?? (fa ? 'persian' : 'gregory'),
    t = (a: string, b: string) => (fa ? a : b),
    weekStart = fa ? 6 : 1;
  const format = new Intl.DateTimeFormat(locale, {
    calendar: cal,
    dateStyle: 'medium',
    timeZone: 'UTC',
  });
  return (
    <div className="tpl-period-picker">
      <CalendarPicker
        id={id}
        locale={locale}
        disabled={disabled}
        calendar={cal}
        value={value ? [value.start] : []}
        onChange={(dates) =>
          onChange(
            dates[0]
              ? (periodFor(dates[0], kind, cal, weekStart) ?? null)
              : null,
          )
        }
      />
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() =>
          onChange(periodFor(today(), kind, cal, weekStart) ?? null)
        }
      >
        {t('دوره جاری', 'Current period')}
      </Button>
      {value && (
        <output>
          {format.format(new Date(value.start + 'T00:00:00Z'))} —{' '}
          {format.format(new Date(value.end + 'T00:00:00Z'))}
        </output>
      )}
    </div>
  );
}
export function TimeRangePicker({
  value,
  onChange,
  locale = 'en',
  disabled,
  id,
  overnight = false,
}: {
  value: { start: string; end: string };
  onChange: (v: { start: string; end: string }) => void;
  locale?: string;
  disabled?: boolean;
  id?: string;
  overnight?: boolean;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  return (
    <div className="tpl-quantity">
      <label>
        {t('از ساعت', 'From')}
        <TemporalInput
          id={id}
          kind="time"
          value={value.start}
          onChange={(start) => onChange({ ...value, start })}
          locale={locale}
          disabled={disabled}
        />
      </label>
      <label>
        {t('تا ساعت', 'To')}
        <TemporalInput
          kind="time"
          value={value.end}
          onChange={(end) => onChange({ ...value, end })}
          locale={locale}
          disabled={disabled}
        />
      </label>
      {(value.start || value.end) && !validTimeRange(value, overnight) && (
        <small role="alert" className="tpl-error">
          {t('بازه زمانی معتبر نیست', 'Invalid time range')}
        </small>
      )}
    </div>
  );
}
export function DateRangePresets({
  onChange,
  locale = 'en',
  disabled,
}: {
  onChange: (v: DatePeriod) => void;
  locale?: string;
  disabled?: boolean;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  return (
    <div className="tpl-row">
      {[1, 7, 30, 90].map((days) => (
        <Button
          key={days}
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => {
            const end = parseStamp(today())!;
            onChange({
              start: dateStamp(addDays(end, 1 - days)),
              end: dateStamp(end),
            });
          }}
        >
          {days === 1
            ? t('امروز', 'Today')
            : t(
                `${new Intl.NumberFormat(locale).format(days)} روز اخیر`,
                `Last ${days} days`,
              )}
        </Button>
      ))}
    </div>
  );
}
