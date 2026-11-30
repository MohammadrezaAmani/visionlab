import { useId, useMemo, useState } from 'react';
import { CalendarPicker } from './CalendarPicker';
import { TemporalInput } from './TemporalInput';
import { TimezoneSelect } from './selectors';
import { SelectField } from '../ui/SelectField';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { asciiDigits } from './model';
import {
  addDays,
  dateStamp,
  parseStamp,
  type DisplayCalendar,
} from './calendar-model';
import {
  allowedDate,
  normalizeZoned,
  normalizeZonedRange,
  normalizeRecurrence,
  occurrences,
  resolveWallTime,
  type DateConstraints,
  type CalendarEvent,
  type ZonedDateTime,
  type Recurrence,
} from './schedule-model';
import './schedule-inputs.css';

type Common = {
  locale?: string;
  disabled?: boolean;
  id?: string;
  calendar?: DisplayCalendar;
  min?: string;
  max?: string;
  constraints?: DateConstraints;
  events?: CalendarEvent[];
  invalid?: boolean;
};
const translate = (locale: string, fa: string, en: string) =>
  locale.startsWith('fa') ? fa : en;
export function ZonedDateTimePicker({
  value,
  onChange,
  locale = 'en',
  disabled,
  id,
  calendar,
  min,
  max,
  constraints,
  events,
  invalid,
}: Common & {
  value: ZonedDateTime | null;
  onChange: (value: ZonedDateTime | null) => void;
}) {
  const uid = useId(),
    t = (fa: string, en: string) => translate(locale, fa, en);
  const defaultZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const draft = value ?? { local: '', zone: defaultZone, instant: '' };
  const resolution = useMemo(
    () => resolveWallTime(draft.local, draft.zone),
    [draft.local, draft.zone],
  );
  const validDate =
    allowedDate(draft.local.slice(0, 10), constraints) &&
    (!min || draft.local.slice(0, 10) >= min) &&
    (!max || draft.local.slice(0, 10) <= max);
  function update(local: string, zone: string) {
    const result = resolveWallTime(local, zone);
    const instant =
      result.kind === 'unique'
        ? result.instants[0]!
        : local === draft.local &&
            zone === draft.zone &&
            result.instants.includes(draft.instant)
          ? draft.instant
          : '';
    onChange({ local, zone, instant });
  }
  return (
    <div className="ds-schedule" aria-invalid={invalid || undefined}>
      <TemporalInput
        id={id ?? uid}
        kind="datetime-local"
        value={draft.local}
        locale={locale}
        disabled={disabled}
        calendar={calendar}
        minDate={min}
        maxDate={max}
        constraints={constraints}
        events={events}
        aria-invalid={invalid}
        onChange={(local) => update(local, draft.zone)}
      />
      <div className="ds-schedule-field">
        <label htmlFor={`${uid}-zone`}>{t('منطقه زمانی', 'Time zone')}</label>
        <TimezoneSelect
          id={`${uid}-zone`}
          value={draft.zone}
          onChange={(zone) => update(draft.local, zone)}
          locale={locale}
          disabled={disabled}
        />
      </div>
      {resolution.kind === 'gap' && (
        <div className="tpl-error" role="alert">
          {t(
            'این ساعت محلی در منطقه زمانی انتخاب‌شده وجود ندارد. ساعت دیگری انتخاب کنید.',
            'This local time does not exist in the selected zone. Choose another time.',
          )}
        </div>
      )}
      {resolution.kind === 'overlap' && (
        <div className="ds-schedule-field">
          <label htmlFor={`${uid}-fold`}>
            {t(
              'این ساعت دو بار رخ می‌دهد؛ زمان دقیق را انتخاب کنید.',
              'This wall time occurs twice; choose the exact instant.',
            )}
          </label>
          <SelectField
            id={`${uid}-fold`}
            label={t('زمان دقیق', 'Exact instant')}
            disabled={disabled}
            value={draft.instant}
            invalid={!draft.instant || invalid}
            options={resolution.instants.map((instant, i) => ({
              value: instant,
              label: `${i === 0 ? t('رخداد اول', 'First occurrence') : t('رخداد دوم', 'Second occurrence')} · ${instant.slice(0, 16).replace('T', ' ')} UTC`,
            }))}
            onChange={(instant) => onChange({ ...draft, instant })}
          />
        </div>
      )}
      {draft.local && resolution.kind === 'invalid' && (
        <small className="ds-caption">
          {t('تاریخ و ساعت را کامل کنید.', 'Complete the date and time.')}
        </small>
      )}
      {draft.local.length >= 10 && !validDate && (
        <small className="tpl-error" role="alert">
          {t(
            'تاریخ خارج از محدوده مجاز است.',
            'Date is outside the allowed schedule.',
          )}
        </small>
      )}
      {validDate && resolution.instants.includes(draft.instant) && (
        <output dir="ltr" className="ds-schedule-result">
          {draft.instant.slice(0, 16).replace('T', ' ')} UTC
        </output>
      )}
      {value && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={disabled}
          onClick={() => onChange(null)}
        >
          {t('پاک‌کردن تاریخ و زمان', 'Clear date and time')}
        </Button>
      )}
    </div>
  );
}
export type ZonedRangeDraft = {
  start: ZonedDateTime | null;
  end: ZonedDateTime | null;
};
export function ZonedDateTimeRangePicker({
  value,
  onChange,
  ...common
}: Common & {
  value: ZonedRangeDraft | null;
  onChange: (value: ZonedRangeDraft | null) => void;
}) {
  const { locale = 'en', disabled, id } = common,
    t = (fa: string, en: string) => translate(locale, fa, en);
  const range = value ?? { start: null, end: null };
  const start = normalizeZoned(range.start),
    end = normalizeZoned(range.end),
    normalized = normalizeZonedRange(range);
  function update(side: 'start' | 'end', next: ZonedDateTime | null) {
    const updated = { ...range, [side]: next };
    onChange(updated.start || updated.end ? updated : null);
  }
  const duration = normalized
    ? (Date.parse(normalized.end.instant) -
        Date.parse(normalized.start.instant)) /
      60000
    : undefined;
  return (
    <div className="ds-schedule-range">
      <fieldset>
        <legend>{t('شروع', 'Start')}</legend>
        <ZonedDateTimePicker
          {...common}
          id={id}
          value={range.start}
          onChange={(next) => update('start', next)}
        />
      </fieldset>
      <fieldset>
        <legend>{t('پایان', 'End')}</legend>
        <ZonedDateTimePicker
          {...common}
          id={undefined}
          value={range.end}
          onChange={(next) => update('end', next)}
        />
      </fieldset>
      {start && end && !normalized && (
        <div className="tpl-error" role="alert">
          {t('پایان نباید قبل از شروع باشد.', 'End cannot precede start.')}
        </div>
      )}
      {duration !== undefined && (
        <output className="ds-schedule-result">
          {t('مدت واقعی', 'Elapsed duration')}:{' '}
          {new Intl.NumberFormat(locale).format(duration)}{' '}
          {t('دقیقه', 'minutes')}
        </output>
      )}
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={() => onChange(null)}
        >
          {t('پاک‌کردن بازه', 'Clear range')}
        </Button>
      )}
    </div>
  );
}
const WEEKDAY_DATE = parseStamp('2024-01-07')!;
function weekdayNames(locale: string) {
  const f = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    timeZone: 'UTC',
  });
  return Array.from({ length: 7 }, (_, i) => ({
    value: i,
    label: f.format(addDays(WEEKDAY_DATE, i)),
  }));
}
export function DateConstraintsEditor({
  value,
  onChange,
  locale = 'en',
  calendar,
  disabled,
}: Common & {
  value: DateConstraints;
  onChange: (value: DateConstraints) => void;
}) {
  const t = (fa: string, en: string) => translate(locale, fa, en),
    weekdays = weekdayNames(locale),
    allowed = value.allowedWeekdays ?? weekdays.map((d) => d.value);
  const [range, setRange] = useState<string[]>([]);
  function toggle(day: number) {
    const next = allowed.includes(day)
      ? allowed.filter((d) => d !== day)
      : [...allowed, day].sort((a, b) => a - b);
    if (next.length)
      onChange({
        ...value,
        allowedWeekdays: next.length === 7 ? undefined : next,
      });
  }
  return (
    <div className="ds-schedule">
      <fieldset>
        <legend>{t('روزهای مجاز هفته', 'Allowed weekdays')}</legend>
        <div className="ds-weekdays">
          {weekdays.map((day) => (
            <Button
              key={day.value}
              type="button"
              variant={allowed.includes(day.value) ? 'default' : 'outline'}
              size="sm"
              aria-pressed={allowed.includes(day.value)}
              disabled={
                disabled ||
                (allowed.length === 1 && allowed.includes(day.value))
              }
              onClick={() => toggle(day.value)}
            >
              {day.label}
            </Button>
          ))}
        </div>
      </fieldset>
      <div className="ds-schedule-field">
        <label>
          {t('تاریخ‌های غیرمجاز / تعطیلات', 'Excluded dates / holidays')}
        </label>
        <CalendarPicker
          mode="multiple"
          calendar={calendar}
          locale={locale}
          value={value.excludedDates ?? []}
          disabled={disabled}
          onChange={(excludedDates) => onChange({ ...value, excludedDates })}
        />
      </div>
      <fieldset>
        <legend>{t('بازه‌های غیرمجاز', 'Excluded ranges')}</legend>
        <div className="ds-schedule-inline">
          <CalendarPicker
            mode="range"
            locale={locale}
            calendar={calendar}
            value={range}
            disabled={disabled}
            onChange={setRange}
          />
          <Button
            type="button"
            variant="outline"
            disabled={disabled || range.length !== 2}
            onClick={() => {
              if (range.length === 2) {
                onChange({
                  ...value,
                  excludedRanges: [
                    ...(value.excludedRanges ?? []),
                    { start: range[0]!, end: range[1]! },
                  ],
                });
                setRange([]);
              }
            }}
          >
            {t('افزودن', 'Add')}
          </Button>
        </div>
        {value.excludedRanges?.map((r, i) => (
          <div className="ds-schedule-inline" key={`${r.start}-${r.end}-${i}`}>
            <span dir="ltr">
              {r.start} – {r.end}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() =>
                onChange({
                  ...value,
                  excludedRanges: value.excludedRanges?.filter(
                    (_, j) => i !== j,
                  ),
                })
              }
            >
              {t('حذف', 'Remove')}
            </Button>
          </div>
        ))}
      </fieldset>
    </div>
  );
}
const defaultRule: Recurrence = {
  start: '',
  frequency: 'weekly',
  interval: 1,
  weekdays: [1],
  end: { kind: 'never' },
};
export function RecurrencePicker({
  value,
  onChange,
  locale = 'en',
  calendar,
  disabled,
  id,
  constraints,
  min,
  max,
  events,
}: Common & {
  value: Recurrence | null;
  onChange: (value: Recurrence | null) => void;
}) {
  const uid = useId(),
    t = (fa: string, en: string) => translate(locale, fa, en),
    rule = value ?? defaultRule;
  const effective = { ...rule, constraints: constraints ?? rule.constraints };
  const valid = normalizeRecurrence(effective);
  const preview = useMemo(() => {
    if (!valid) return [];
    const date = parseStamp(valid.start)!;
    const horizon = addDays(date, 366 * 5),
      last = parseStamp('9999-12-31')!;
    const bound = dateStamp(horizon > last ? last : horizon);
    const through =
      valid.end.kind === 'until' && valid.end.date < bound
        ? valid.end.date
        : bound;
    return occurrences(valid, through, 8);
  }, [
    valid?.start,
    valid?.frequency,
    valid?.interval,
    JSON.stringify(valid?.weekdays),
    JSON.stringify(valid?.end),
    JSON.stringify(valid?.constraints),
  ]);
  const fmt = new Intl.DateTimeFormat(locale, {
    calendar: calendar ?? (locale.startsWith('fa') ? 'persian' : 'gregory'),
    dateStyle: 'medium',
    timeZone: 'UTC',
  });
  const patch = (changes: Partial<Recurrence>) =>
    onChange({ ...rule, ...changes });
  const setFrequency = (frequency: Recurrence['frequency']) =>
    patch({
      frequency,
      weekdays:
        frequency === 'weekly'
          ? rule.weekdays.length
            ? rule.weekdays
            : [parseStamp(rule.start)?.getUTCDay() ?? 1]
          : [],
    });
  return (
    <div className="ds-schedule">
      <div className="ds-schedule-field">
        <label htmlFor={id ?? uid}>{t('تاریخ شروع', 'Start date')}</label>
        <CalendarPicker
          id={id ?? uid}
          locale={locale}
          calendar={calendar}
          min={min}
          max={max}
          constraints={constraints}
          events={events}
          disabled={disabled}
          value={rule.start ? [rule.start] : []}
          onChange={(v) => patch({ start: v[0] ?? '' })}
        />
      </div>
      <div className="ds-schedule-pair">
        <div className="ds-schedule-field">
          <label>{t('تکرار', 'Repeat')}</label>
          <SelectField
            label={t('تکرار', 'Repeat')}
            value={rule.frequency}
            disabled={disabled}
            options={[
              { value: 'daily', label: t('روزانه', 'Daily') },
              { value: 'weekly', label: t('هفتگی', 'Weekly') },
              { value: 'monthly', label: t('ماهانه', 'Monthly') },
              { value: 'yearly', label: t('سالانه', 'Yearly') },
            ]}
            onChange={(v) => setFrequency(v as Recurrence['frequency'])}
          />
        </div>
        <div className="ds-schedule-field">
          <label htmlFor={`${uid}-interval`}>
            {t('هر چند دوره', 'Every N periods')}
          </label>
          <Input
            id={`${uid}-interval`}
            inputMode="numeric"
            dir="ltr"
            value={rule.interval || ''}
            disabled={disabled}
            aria-invalid={
              !Number.isSafeInteger(rule.interval) || rule.interval < 1
            }
            onChange={(e) => {
              const v = asciiDigits(e.target.value);
              if (/^\d*$/.test(v)) patch({ interval: Number(v) });
            }}
          />
        </div>
      </div>
      {rule.frequency === 'weekly' && (
        <fieldset>
          <legend>{t('روزهای تکرار', 'Repeat on')}</legend>
          <div className="ds-weekdays">
            {weekdayNames(locale).map((day) => (
              <Button
                key={day.value}
                type="button"
                size="sm"
                variant={
                  rule.weekdays.includes(day.value) ? 'default' : 'outline'
                }
                aria-pressed={rule.weekdays.includes(day.value)}
                disabled={disabled}
                onClick={() =>
                  patch({
                    weekdays: rule.weekdays.includes(day.value)
                      ? rule.weekdays.filter((v) => v !== day.value)
                      : [...rule.weekdays, day.value],
                  })
                }
              >
                {day.label}
              </Button>
            ))}
          </div>
        </fieldset>
      )}
      <div className="ds-schedule-field">
        <label>{t('پایان تکرار', 'End repeat')}</label>
        <SelectField
          label={t('پایان تکرار', 'End repeat')}
          disabled={disabled}
          value={rule.end.kind}
          options={[
            { value: 'never', label: t('بدون پایان', 'Never') },
            { value: 'count', label: t('تعداد رخداد', 'After count') },
            { value: 'until', label: t('تا تاریخ', 'Until date') },
          ]}
          onChange={(kind) => {
            patch({
              end:
                kind === 'count'
                  ? { kind: 'count', count: 10 }
                  : kind === 'until'
                    ? { kind: 'until', date: rule.start }
                    : { kind: 'never' },
            });
          }}
        />
      </div>
      {rule.end.kind === 'count' && (
        <div className="ds-schedule-field">
          <label htmlFor={`${uid}-count`}>
            {t('تعداد رخداد', 'Occurrence count')}
          </label>
          <Input
            id={`${uid}-count`}
            inputMode="numeric"
            dir="ltr"
            disabled={disabled}
            value={rule.end.count || ''}
            aria-invalid={
              rule.end.count < 1 || !Number.isSafeInteger(rule.end.count)
            }
            onChange={(e) => {
              const v = asciiDigits(e.target.value);
              if (/^\d*$/.test(v)) {
                patch({ end: { kind: 'count', count: Number(v) } });
              }
            }}
          />
        </div>
      )}
      {rule.end.kind === 'until' && (
        <CalendarPicker
          locale={locale}
          calendar={calendar}
          disabled={disabled}
          min={rule.start || min}
          max={max}
          value={rule.end.date ? [rule.end.date] : []}
          onChange={(v) => patch({ end: { kind: 'until', date: v[0] ?? '' } })}
        />
      )}
      {!constraints && (
        <DateConstraintsEditor
          value={rule.constraints ?? {}}
          onChange={(constraints) => patch({ constraints })}
          locale={locale}
          calendar={calendar}
          disabled={disabled}
        />
      )}
      {(rule.frequency === 'monthly' || rule.frequency === 'yearly') && (
        <small className="ds-caption">
          {t(
            'تکرار بر اساس تقویم میلادی محاسبه می‌شود؛ روز ناموجود در ماه رد می‌شود.',
            'Recurrence uses Gregorian dates; nonexistent month days are skipped.',
          )}
        </small>
      )}
      {value && !valid && (
        <small className="tpl-error" role="alert">
          {t('قواعد تکرار را کامل کنید.', 'Complete the recurrence rule.')}
        </small>
      )}
      {valid && (
        <div className="ds-schedule-preview">
          <strong>{t('پیش‌نمایش رخدادها', 'Occurrence preview')}</strong>
          {preview.length ? (
            <ol>
              {preview.map((date) => (
                <li key={date}>{fmt.format(parseStamp(date)!)}</li>
              ))}
            </ol>
          ) : (
            <small>
              {t(
                'در محدوده پیش‌نمایش رخدادی نیست.',
                'No occurrence in the preview window.',
              )}
            </small>
          )}
          <small className="ds-caption">
            {t(
              'حداکثر ۸ رخداد در پنج سال آینده یا تا پایان تعیین‌شده.',
              'Up to eight occurrences within five years or the specified end.',
            )}
          </small>
        </div>
      )}
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          onClick={() => onChange(null)}
        >
          {t('پاک‌کردن تکرار', 'Clear recurrence')}
        </Button>
      )}
    </div>
  );
}
