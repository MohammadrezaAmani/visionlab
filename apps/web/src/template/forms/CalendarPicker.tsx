import './schedule-inputs.css';
import {
  allowedDate,
  allowedDateRange,
  type DateConstraints,
  type CalendarEvent,
} from './schedule-model';
import { ActionButton } from '@/template/ui/action-button';
import { Input } from '../ui/Input';
import { asciiDigits } from './model';
import { SelectField } from '../ui/SelectField';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/template/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/template/shadcn/dialog';
import {
  addDays,
  dateStamp,
  parseStamp,
  monthGrid,
  monthStart,
  nextMonth,
  previousMonth,
  calendarYear,
  calendarYearStart,
  type DisplayCalendar,
} from './calendar-model';
export type CalendarProps = {
  constraints?: DateConstraints;
  events?: CalendarEvent[];
  value: string[];
  onChange: (dates: string[]) => void;
  mode?: 'single' | 'range' | 'multiple';
  locale?: string;
  dir?: 'rtl' | 'ltr';
  calendar?: DisplayCalendar;
  weekStart?: number;
  min?: string;
  max?: string;
  id?: string;
  disabled?: boolean;
};
export function CalendarPicker({
  value,
  onChange,
  mode = 'single',
  locale = 'en',
  dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr',
  calendar = locale.startsWith('fa') ? 'persian' : 'gregory',
  weekStart = locale.startsWith('fa') ? 6 : locale === 'en-US' ? 0 : 1,
  min,
  max,
  id,
  disabled,
  constraints,
  events = [],
}: CalendarProps) {
  const fa = locale.startsWith('fa'),
    rtl = dir === 'rtl',
    t = (a: string, b: string) => (fa ? a : b);
  const now = new Date();
  const today = `${String(now.getFullYear()).padStart(4, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const [open, setOpen] = useState(false),
    [anchor, setAnchor] = useState(
      () => parseStamp(value[0] ?? today) ?? new Date(),
    ),
    [focus, setFocus] = useState(
      parseStamp(value[0] ?? '') ? value[0]! : today,
    ),
    [chosenCalendar, setChosenCalendar] = useState<DisplayCalendar>(calendar);
  const focusRequested = useRef(false),
    root = useRef<HTMLDivElement>(null);
  const grid = useMemo(
    () => monthGrid(anchor, chosenCalendar, weekStart),
    [anchor, chosenCalendar, weekStart],
  );
  const full = new Intl.DateTimeFormat(locale, {
    calendar: chosenCalendar,
    timeZone: 'UTC',
    dateStyle: 'full',
  });
  const short = new Intl.DateTimeFormat(locale, {
    calendar: chosenCalendar,
    timeZone: 'UTC',
    dateStyle: 'medium',
  });
  const month = new Intl.DateTimeFormat(locale, {
    calendar: chosenCalendar,
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
  const weekdays = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    weekday: 'short',
  });
  const number = new Intl.NumberFormat(locale);
  const year = calendarYear(anchor, chosenCalendar),
    yearId = useId();
  const [yearDraft, setYearDraft] = useState('');
  useEffect(() => setYearDraft(String(year)), [year, chosenCalendar]);
  const monthChoices = useMemo(() => {
    let d = calendarYearStart(anchor, chosenCalendar, year);
    const format = new Intl.DateTimeFormat(locale, {
      calendar: chosenCalendar,
      timeZone: 'UTC',
      month: 'long',
    });
    return Array.from({ length: 12 }, () => {
      const choice = { value: dateStamp(d), label: format.format(d) };
      d = nextMonth(d, chosenCalendar);
      return choice;
    });
  }, [year, chosenCalendar, locale]);
  const navigate = (date: Date) => {
    setAnchor(date);
    setFocus(dateStamp(date));
  };
  const jumpYear = () => {
    const y = Number(asciiDigits(yearDraft));
    if (y === year) return;
    const minimum = Math.max(
      1,
      calendarYear(
        parseStamp(min ?? '0001-01-01') ?? parseStamp('0001-01-01')!,
        chosenCalendar,
      ),
    );
    const maximum = calendarYear(
      parseStamp(max ?? '9999-12-31') ?? parseStamp('9999-12-31')!,
      chosenCalendar,
    );
    if (Number.isInteger(y) && y >= minimum && y <= maximum) {
      const start = calendarYearStart(anchor, chosenCalendar, y);
      if (parseStamp(dateStamp(start))) {
        navigate(start);
        return;
      }
    }
    setYearDraft(String(year));
  };
  const blocked = (stamp: string) =>
    !allowedDate(stamp, constraints) ||
    Boolean((min && stamp < min) || (max && stamp > max)) ||
    (mode === 'range' &&
      value.length === 1 &&
      !allowedDateRange(
        ...([value[0]!, stamp].sort() as [string, string]),
        constraints,
      ));
  const eventMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const event of events) {
      if (parseStamp(event.date))
        map.set(event.date, [...(map.get(event.date) ?? []), event.title]);
    }
    return map;
  }, [events]);
  useEffect(() => {
    if (open && focusRequested.current) {
      root.current
        ?.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)
        ?.focus();
      focusRequested.current = false;
    }
  }, [focus, open, anchor]);
  const choose = (stamp: string) => {
    if (blocked(stamp)) return;
    if (mode === 'single') {
      onChange([stamp]);
      setOpen(false);
    } else if (mode === 'multiple')
      onChange(
        value.includes(stamp)
          ? value.filter((d) => d !== stamp)
          : [...value, stamp].sort(),
      );
    else if (value.length !== 1) onChange([stamp]);
    else onChange([value[0]!, stamp].sort());
  };
  const shift = (date: Date) => {
    const stamp = dateStamp(date);
    setFocus(stamp);
    setAnchor(date);
    focusRequested.current = true;
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          const stamp = parseStamp(value[0] ?? '') ? value[0]! : today;
          setAnchor(parseStamp(stamp) ?? new Date());
          setFocus(stamp);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button
          id={id}
          dir={dir}
          type="button"
          variant="outline"
          className="tpl-select-trigger"
          disabled={disabled}
        >
          <span>
            {value.length
              ? value
                  .map((d) =>
                    parseStamp(d) ? short.format(parseStamp(d)!) : d,
                  )
                  .join(mode === 'range' ? ' – ' : ', ')
              : t('انتخاب تاریخ', 'Choose date')}
          </span>
          <CalendarDays size={16} />
        </Button>
      </DialogTrigger>
      <DialogContent className="tpl-select-dialog" dir={dir}>
        <DialogTitle>{t('انتخاب تاریخ', 'Choose date')}</DialogTitle>
        <DialogDescription>
          {mode === 'range'
            ? t(
                'تاریخ شروع و پایان را انتخاب کنید.',
                'Choose the start and end dates.',
              )
            : mode === 'multiple'
              ? t('چند تاریخ را انتخاب کنید.', 'Select multiple dates.')
              : t('یک تاریخ را انتخاب کنید.', 'Select a date.')}
        </DialogDescription>
        <div className="tpl-calendar-head">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('ماه قبل', 'Previous month')}
            onClick={() => shift(previousMonth(anchor, chosenCalendar))}
          >
            {rtl ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
          </Button>
          <strong>{month.format(anchor)}</strong>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('ماه بعد', 'Next month')}
            onClick={() => shift(nextMonth(anchor, chosenCalendar))}
          >
            {rtl ? <ChevronLeft size={17} /> : <ChevronRight size={17} />}
          </Button>
        </div>
        <label className="tpl-calendar-choice">
          {t('تقویم', 'Calendar')}
          <SelectField
            value={chosenCalendar}
            label={t('تقویم', 'Calendar')}
            dir={dir}
            onChange={(next) => setChosenCalendar(next as DisplayCalendar)}
            options={[
              { value: 'gregory', label: t('میلادی', 'Gregorian') },
              { value: 'persian', label: t('شمسی', 'Persian') },
              {
                value: 'islamic-civil',
                label: t('قمری حسابی', 'Islamic civil'),
              },
            ]}
          />
        </label>
        <div className="tpl-calendar-jump">
          <div>
            <label>{t('ماه', 'Month')}</label>
            <SelectField
              value={dateStamp(monthStart(anchor, chosenCalendar))}
              label={t('ماه', 'Month')}
              dir={dir}
              options={monthChoices}
              onChange={(v) => {
                const date = parseStamp(v);
                if (date) navigate(date);
              }}
            />
          </div>
          <div>
            <label htmlFor={`${yearId}-year`}>{t('سال', 'Year')}</label>
            <Input
              id={`${yearId}-year`}
              dir="ltr"
              inputMode="numeric"
              value={yearDraft}
              onChange={(e) => setYearDraft(asciiDigits(e.target.value))}
              onBlur={jumpYear}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  jumpYear();
                }
              }}
            />
          </div>
        </div>
        <div
          ref={root}
          className="tpl-calendar-grid"
          role="group"
          aria-label={month.format(anchor)}
          onKeyDown={(e) => {
            const offsets: Record<string, number> = {
              ArrowRight: rtl ? -1 : 1,
              ArrowLeft: rtl ? 1 : -1,
              ArrowDown: 7,
              ArrowUp: -7,
            };
            const date = parseStamp(focus);
            if (!date) return;
            if (e.key in offsets) {
              e.preventDefault();
              shift(addDays(date, offsets[e.key]!));
            } else if (e.key === 'PageUp' || e.key === 'PageDown') {
              e.preventDefault();
              shift(
                e.key === 'PageUp'
                  ? previousMonth(date, chosenCalendar)
                  : nextMonth(date, chosenCalendar),
              );
            }
          }}
        >
          {Array.from({ length: 7 }, (_, i) => (
            <span className="tpl-weekday" key={i}>
              {weekdays.format(
                addDays(new Date('2024-01-07T00:00:00Z'), (weekStart + i) % 7),
              )}
            </span>
          ))}
          {grid.map((day) => {
            const inRange =
              mode === 'range' &&
              value.length === 2 &&
              day.stamp >= value[0]! &&
              day.stamp <= value[1]!;
            return (
              <ActionButton
                key={day.stamp}
                type="button"
                data-date={day.stamp}
                data-other={!day.inMonth}
                data-range={inRange}
                data-today={day.stamp === today}
                data-calendar-event={eventMap.has(day.stamp)}
                title={eventMap.get(day.stamp)?.join(' · ')}
                aria-label={[
                  parseStamp(day.stamp)
                    ? full.format(parseStamp(day.stamp)!)
                    : day.stamp,
                  ...(eventMap.get(day.stamp) ?? []),
                ].join(' · ')}
                aria-pressed={value.includes(day.stamp)}
                aria-disabled={blocked(day.stamp)}
                tabIndex={day.stamp === focus ? 0 : -1}
                onFocus={() => setFocus(day.stamp)}
                onClick={() => choose(day.stamp)}
              >
                {number.format(day.day)}
              </ActionButton>
            );
          })}
        </div>
        {eventMap.get(focus)?.length ? (
          <div className="ds-calendar-events" aria-live="polite">
            {eventMap.get(focus)!.map((title, i) => (
              <div key={i}>{title}</div>
            ))}
          </div>
        ) : null}
        <div className="tpl-row">
          <Button
            type="button"
            variant="outline"
            onClick={() => shift(parseStamp(today)!)}
          >
            {t('امروز', 'Today')}
          </Button>
          <Button type="button" variant="ghost" onClick={() => onChange([])}>
            {t('پاک‌کردن', 'Clear')}
          </Button>
          {mode !== 'single' && (
            <Button type="button" onClick={() => setOpen(false)}>
              {t('تأیید', 'Done')}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
