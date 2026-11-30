import { Button } from '@/template/ui/Button';
import { useId } from 'react';
import { Input } from '@/template/ui/Input';
import { SelectField } from '../ui/SelectField';
import { CalendarPicker } from './CalendarPicker';
import { parseStamp, type DisplayCalendar } from './calendar-model';
import type { DateConstraints, CalendarEvent } from './schedule-model';
import { asciiDigits } from './model';

/** ISO local values: HH:mm, yyyy-MM or yyyy-MM-ddTHH:mm (no implicit timezone). */
export function TemporalInput({
  kind,
  value,
  onChange,
  id,
  locale = 'en',
  disabled,
  calendar,
  minDate,
  maxDate,
  constraints,
  events,
  'aria-invalid': invalid,
  'aria-describedby': describedBy,
}: {
  kind: 'time' | 'month' | 'datetime-local';
  calendar?: DisplayCalendar;
  minDate?: string;
  maxDate?: string;
  constraints?: DateConstraints;
  events?: CalendarEvent[];
  value: string;
  onChange: (v: string) => void;
  id?: string;
  locale?: string;
  disabled?: boolean;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}) {
  const uid = useId(),
    fieldId = id ?? uid,
    fa = locale.startsWith('fa'),
    dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
  const t = (a: string, b: string) => (fa ? a : b);
  const format = new Intl.NumberFormat(locale, {
    minimumIntegerDigits: 2,
    useGrouping: false,
  });
  const hours = Array.from({ length: 24 }, (_, i) => ({
    value: String(i).padStart(2, '0'),
    label: format.format(i),
  }));
  const minutes = Array.from({ length: 60 }, (_, i) => ({
    value: String(i).padStart(2, '0'),
    label: format.format(i),
  }));
  const months = Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1).padStart(2, '0'),
    label: new Intl.DateTimeFormat(locale, {
      calendar: 'gregory',
      month: 'long',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(2024, i, 1))),
  }));
  const [date = '', time = ''] =
    kind === 'datetime-local' ? value.split('T') : ['', value];
  const [hour = '', minute = '', second] = time.split(':');
  const setTime = (h: string, m: string) => {
    const next = `${h}:${m}${second === undefined ? '' : `:${second}`}`;
    onChange(kind === 'datetime-local' ? `${date}T${next}` : next);
  };
  if (kind === 'month') {
    const [year = '', month = ''] = value.split('-');
    const update = (y: string, m: string) =>
      onChange(y || m ? `${y}-${m}` : '');
    return (
      <div className="tpl-temporal" dir={dir} aria-describedby={describedBy}>
        <div>
          <label htmlFor={fieldId}>{t('سال میلادی', 'Gregorian year')}</label>
          <Input
            id={fieldId}
            disabled={disabled}
            aria-invalid={invalid || (!!year && !/^\d{4}$/.test(year))}
            inputMode="numeric"
            dir="ltr"
            value={year}
            onChange={(e) =>
              update(
                asciiDigits(e.target.value).replace(/\D/g, '').slice(0, 4),
                month,
              )
            }
            placeholder="YYYY"
          />
        </div>
        <div>
          <label>{t('ماه میلادی', 'Gregorian month')}</label>
          <SelectField
            label={t('ماه میلادی', 'Gregorian month')}
            dir={dir}
            disabled={disabled}
            value={month}
            options={months}
            onChange={(m) => update(year, m)}
          />
        </div>
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="tpl-temporal-clear"
            disabled={disabled}
            onClick={() => onChange('')}
          >
            {t('پاک‌کردن', 'Clear')}
          </Button>
        )}
      </div>
    );
  }
  return (
    <div className="tpl-temporal" dir={dir} aria-describedby={describedBy}>
      {kind === 'datetime-local' && (
        <div className="tpl-temporal-date">
          <label htmlFor={fieldId}>{t('تاریخ', 'Date')}</label>
          <CalendarPicker
            id={fieldId}
            locale={locale}
            dir={dir}
            calendar={calendar}
            min={minDate}
            max={maxDate}
            constraints={constraints}
            events={events}
            disabled={disabled}
            value={parseStamp(date) ? [date] : []}
            onChange={(dates) =>
              onChange(
                dates[0]
                  ? `${dates[0]}T${time || '00:00'}`
                  : time
                    ? `T${time}`
                    : '',
              )
            }
          />
        </div>
      )}
      <div>
        <label>{t('ساعت', 'Hour')}</label>
        <SelectField
          id={kind === 'time' ? fieldId : undefined}
          label={t('ساعت', 'Hour')}
          dir={dir}
          disabled={disabled}
          invalid={invalid}
          value={hour}
          options={hours}
          onChange={(h) => setTime(h, minute || '00')}
        />
      </div>
      <div>
        <label>{t('دقیقه', 'Minute')}</label>
        <SelectField
          label={t('دقیقه', 'Minute')}
          dir={dir}
          disabled={disabled}
          invalid={invalid}
          value={minute}
          options={minutes}
          onChange={(m) => setTime(hour || '00', m)}
        />
      </div>
      {value && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="tpl-temporal-clear"
          disabled={disabled}
          onClick={() => onChange('')}
        >
          {t('پاک‌کردن', 'Clear')}
        </Button>
      )}
    </div>
  );
}
