import { useState } from 'react';
import {
  ZonedDateTimePicker,
  ZonedDateTimeRangePicker,
  RecurrencePicker,
  DateConstraintsEditor,
  type ZonedRangeDraft,
} from './ScheduleInputs';
import { IconPicker, FontPicker, LocalePicker } from './SpecializedPickers';
import { Autocomplete } from './Autocomplete';
import { CalendarPicker } from './CalendarPicker';
import { Surface, Heading, Caption } from '../ui/Content';
import { Grid } from '../ui/foundation';
import type {
  ZonedDateTime,
  Recurrence,
  DateConstraints,
} from './schedule-model';
const supportedLocales = ['fa-IR', 'en-US', 'en-GB', 'ar', 'tr-TR', 'ru-RU'];
export function ScheduleGallery({
  locale,
  disabled,
  invalid,
}: {
  locale: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const [zoned, setZoned] = useState<ZonedDateTime | null>(null),
    [range, setRange] = useState<ZonedRangeDraft | null>(null),
    [recurrence, setRecurrence] = useState<Recurrence | null>(null),
    [constraints, setConstraints] = useState<DateConstraints>({}),
    [dates, setDates] = useState<string[]>([]),
    [icon, setIcon] = useState(''),
    [font, setFont] = useState('system-ui'),
    [language, setLanguage] = useState(''),
    [suggestion, setSuggestion] = useState('');
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const shared = { locale, disabled, invalid };
  return (
    <div className="ds-schedule">
      <Grid minWidth={280}>
        <Surface>
          <Heading level={4}>IconPicker</Heading>
          <Caption>
            {t(
              'فهرست واقعی Lucide با پیش‌نمایش',
              'Lucide catalog with live previews',
            )}
          </Caption>
          <IconPicker {...shared} value={icon} onChange={setIcon} />
        </Surface>
        <Surface>
          <Heading level={4}>FontPicker</Heading>
          <FontPicker {...shared} value={font} onChange={setFont} />
        </Surface>
        <Surface>
          <Heading level={4}>LocalePicker</Heading>
          <LocalePicker
            {...shared}
            value={language}
            codes={supportedLocales}
            onChange={setLanguage}
          />
        </Surface>
        <Surface>
          <Heading level={4}>Autocomplete</Heading>
          <Caption>
            {t(
              'پیشنهاد منطقه زمانی؛ ورود آزاد هم ممکن است.',
              'Time zone suggestions; free input is allowed.',
            )}
          </Caption>
          <Autocomplete
            {...shared}
            value={suggestion}
            onChange={setSuggestion}
            options={[
              'UTC',
              ...(typeof Intl.supportedValuesOf === 'function'
                ? Intl.supportedValuesOf('timeZone')
                : []),
            ].map((value) => ({ value, label: value.replaceAll('_', ' ') }))}
          />
        </Surface>
      </Grid>
      <Grid minWidth={340}>
        <Surface>
          <Heading level={4}>DateConstraintsEditor</Heading>
          <DateConstraintsEditor
            {...shared}
            value={constraints}
            onChange={(v) => {
              setConstraints(v);
              setDates([]);
            }}
          />
          <Caption>
            {t(
              'آزمایش تقویم با محدودیت‌های تعیین‌شده',
              'Test the calendar with these constraints',
            )}
          </Caption>
          <CalendarPicker
            locale={locale}
            disabled={disabled}
            mode="range"
            value={dates}
            onChange={setDates}
            constraints={constraints}
          />
        </Surface>
        <Surface>
          <Heading level={4}>ZonedDateTimePicker</Heading>
          <ZonedDateTimePicker {...shared} value={zoned} onChange={setZoned} />
        </Surface>
      </Grid>
      <Surface>
        <Heading level={4}>ZonedDateTimeRangePicker</Heading>
        <ZonedDateTimeRangePicker
          {...shared}
          value={range}
          onChange={setRange}
        />
      </Surface>
      <Surface>
        <Heading level={4}>RecurrencePicker</Heading>
        <RecurrencePicker
          {...shared}
          value={recurrence}
          onChange={setRecurrence}
        />
      </Surface>
    </div>
  );
}
