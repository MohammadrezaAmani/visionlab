import { FileDropzone } from './forms/controls';
import { FileQueue } from './forms/FileQueue';
import { MediaRecorderInput } from './forms/MediaRecorderInput';
import { DensityControl } from './ui/Density';
import { useState } from 'react';
import { z } from 'zod';
import { measurementUnits } from './forms/quantity-model';
import { Button } from './ui/Button';
import {
  Caption,
  Counter,
  Flex,
  Heading,
  Highlight,
  ListGroup,
  Paragraph,
  Section,
  SegmentedControl,
  Surface,
  Tag,
} from './ui/Content';
import { Input } from './ui/Input';
import { Textarea } from './ui/Textarea';
import { SchemaForm, type FormStep, type FormValues } from './forms/SchemaForm';

export function FoundationGallery({ locale }: { locale: string }) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const [tone, setTone] = useState<'default' | 'subtle' | 'raised'>('default');
  const [text, setText] = useState(''),
    [query, setQuery] = useState(''),
    [tags, setTags] = useState<string[]>([]),
    [tag, setTag] = useState('');
  function add() {
    const next = tag.trim();
    if (next && !tags.includes(next)) {
      setTags((old) => [...old, next]);
      setTag('');
    }
  }
  return (
    <Section
      title={t('محتوا و چیدمان', 'Content and layout')}
      description={t(
        'کامپوننت‌های قابل ترکیب با توکن‌های مشترک',
        'Composable components using shared tokens',
      )}
    >
      <DensityControl locale={locale} />
      <SegmentedControl
        value={tone}
        onChange={(v) => setTone(v as typeof tone)}
        label={t('نوع سطح', 'Surface tone')}
        options={[
          { value: 'default', label: t('عادی', 'Default') },
          { value: 'subtle', label: t('ملایم', 'Subtle') },
          { value: 'raised', label: t('برجسته', 'Raised') },
        ]}
      />
      <Surface tone={tone}>
        <Heading level={3}>{t('عنوان', 'Heading')}</Heading>
        <Paragraph>
          {t(
            'متن استاندارد با اندازه و فاصله خطوط مشترک.',
            'Standard text with shared typography.',
          )}
        </Paragraph>
        <Caption>{t('متن کمکی', 'Supporting text')}</Caption>
      </Surface>
      <Surface>
        <Heading level={3}>{t('برجسته‌سازی متن', 'Text highlighting')}</Heading>
        <Flex direction="column" align="stretch">
          <Textarea
            value={text}
            placeholder={t('متن دلخواه', 'Enter text')}
            aria-label={t('متن', 'Text')}
            onChange={(e) => setText(e.target.value)}
          />
          <Input
            value={query}
            aria-label={t('عبارت جست‌وجو', 'Search term')}
            placeholder={t('عبارت جست‌وجو', 'Search term')}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Paragraph>
            <Highlight text={text} query={query} />
          </Paragraph>
        </Flex>
      </Surface>
      <Surface>
        <Flex justify="space-between">
          <Heading level={3}>{t('برچسب‌ها و فهرست', 'Tags and list')}</Heading>
          <Counter value={tags.length} locale={locale} />
        </Flex>
        <Flex>
          <Input
            aria-label={t('برچسب جدید', 'New tag')}
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
          />
          <Button
            type="button"
            disabled={!tag.trim() || tags.includes(tag.trim())}
            onClick={add}
          >
            {t('افزودن', 'Add')}
          </Button>
        </Flex>
        <Flex wrap>
          {tags.map((item) => (
            <Tag
              key={item}
              removeLabel={`${t('حذف', 'Remove')} ${item}`}
              onRemove={() => setTags((old) => old.filter((v) => v !== item))}
            >
              {item}
            </Tag>
          ))}
        </Flex>
        {tags.length > 0 && (
          <ListGroup
            label={t('فهرست برچسب‌ها', 'Tag list')}
            items={tags.map((item, index) => ({
              id: item,
              content: item,
              description: `#${index + 1}`,
              action: (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setTags((old) => old.filter((v) => v !== item))
                  }
                >
                  {t('حذف', 'Remove')}
                </Button>
              ),
            }))}
          />
        )}
      </Surface>
    </Section>
  );
}
const specialSchema = z.object({
  rich: z.string(),
  formula: z.string(),
  location: z.object({
    country: z.string(),
    state: z.string(),
    city: z.string(),
  }),
  ip: z.string(),
  mac: z.string(),
  coordinates: z
    .object({ latitude: z.number(), longitude: z.number() })
    .nullable(),
  duration: z.number().nonnegative().nullable(),
  rating: z.number().int().min(1).max(5).nullable(),
  json: z.string(),
  phone: z.string(),
  country: z.string(),
  code: z.string(),
  query: z.string(),
  money: z.object({ amount: z.string(), currency: z.string() }),
  measurement: z.object({ value: z.number(), unit: z.string() }),
  masked: z.string(),
  structured: z.unknown(),
  gradient: z.unknown(),
  week: z.unknown(),
  quarter: z.unknown(),
  year: z.unknown(),
  timeRange: z.unknown(),
});
const defaults: FormValues = {
  rich: '',
  formula: '',
  location: { country: '', state: '', city: '' },
  ip: '',
  mac: '',
  coordinates: null,
  duration: null,
  rating: null,
  json: '',
  phone: '',
  country: '',
  code: '',
  query: '',
  money: { amount: '0.00', currency: 'USD' },
  measurement: { value: 0, unit: 'm' },
  masked: '',
  structured: {},
  gradient: {
    angle: 90,
    stops: [
      { id: 'start', position: 0, color: '#000000' },
      { id: 'end', position: 100, color: '#ffffff' },
    ],
  },
  week: null,
  quarter: null,
  year: null,
  timeRange: { start: '00:00', end: '00:00' },
};
export function SpecialInputGallery({ locale }: { locale: string }) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const [result, setResult] = useState<FormValues | null>(null),
    [media, setMedia] = useState<File | null>(null),
    [images, setImages] = useState<File[]>([]);
  const steps: FormStep[] = [
    {
      id: 'special',
      title: t('ورودی‌های تخصصی', 'Specialized inputs'),
      fields: [
        { name: 'ip', type: 'ip', label: t('نشانی IP', 'IP address') },
        { name: 'mac', type: 'mac', label: t('نشانی MAC', 'MAC address') },
        {
          name: 'coordinates',
          type: 'coordinates',
          label: t('مختصات', 'Coordinates'),
          wide: true,
        },
        {
          name: 'duration',
          type: 'duration',
          label: t('مدت زمان', 'Duration'),
        },
        {
          name: 'rating',
          type: 'rating',
          label: t('امتیاز', 'Rating'),
          max: 5,
        },
        {
          name: 'json',
          type: 'json',
          label: t('ویرایش JSON', 'JSON editor'),
          wide: true,
        },
      ],
    },
    {
      id: 'quantity',
      title: t('مقادیر', 'Quantities'),
      fields: [
        {
          name: 'phone',
          type: 'phone',
          label: t('شماره تلفن', 'Phone number'),
          defaultCountry: locale.startsWith('fa') ? 'IR' : 'US',
        },
        { name: 'country', type: 'country', label: t('کشور', 'Country') },
        {
          name: 'location',
          type: 'location',
          label: t('کشور، استان و شهر', 'Country, state and city'),
          wide: true,
        },
        { name: 'money', type: 'money', label: t('مبلغ', 'Money') },
        {
          name: 'measurement',
          type: 'measurement',
          label: t('اندازه و تبدیل واحد', 'Measurement'),
          units: measurementUnits.filter((u) => u.dimension === 'length'),
        },
        {
          name: 'masked',
          type: 'masked',
          label: t('ورودی الگو', 'Masked input'),
          mask: 'AA-####',
        },
      ],
    },
    {
      id: 'time',
      title: t('دوره‌های زمانی', 'Date periods'),
      fields: [
        { name: 'week', type: 'week-period', label: t('هفته', 'Week') },
        { name: 'quarter', type: 'quarter-period', label: t('فصل', 'Quarter') },
        { name: 'year', type: 'year-period', label: t('سال', 'Year') },
        {
          name: 'timeRange',
          type: 'time-range',
          label: t('بازه زمانی', 'Time range'),
          wide: true,
        },
      ],
    },
    {
      id: 'editors',
      title: t('رنگ و ویرایشگرها', 'Color and editors'),
      fields: [
        {
          name: 'gradient',
          type: 'gradient',
          label: t('گرادیان', 'Gradient'),
          wide: true,
        },
        {
          name: 'structured',
          type: 'structured',
          label: t('داده ساختاری', 'Structured data'),
          wide: true,
        },
        { name: 'code', type: 'code', label: t('کد', 'Code'), wide: true },
        { name: 'query', type: 'query', label: 'SQL', wide: true },
        {
          name: 'rich',
          type: 'rich-text',
          label: t('متن غنی', 'Rich text'),
          wide: true,
        },
        {
          name: 'formula',
          type: 'formula',
          label: t('فرمول', 'Formula'),
          wide: true,
        },
      ],
    },
  ];
  return (
    <Section
      title={t('ورودی‌های تخصصی', 'Specialized inputs')}
      description={t(
        'مقادیر واردشده واقعاً اعتبارسنجی می‌شوند؛ مدت زمان به ثانیه و مختصات به درجه ذخیره می‌شوند.',
        'Entered values are actually validated. Duration uses seconds; coordinates use degrees.',
      )}
    >
      <SchemaForm
        schema={specialSchema}
        defaultValues={defaults}
        steps={steps}
        locale={locale}
        submitLabel={t('اعتبارسنجی و مشاهده خروجی', 'Validate and show output')}
        onSubmit={(values) => setResult(values)}
      />
      {result && (
        <Surface>
          <Heading level={3}>
            {t('خروجی معتبر فرم', 'Validated form output')}
          </Heading>
          <pre className="ds-form-output" dir="ltr">
            {JSON.stringify(result, null, 2)}
          </pre>
        </Surface>
      )}
      <Surface>
        <Heading level={3}>{t('ویرایش تصویر', 'Image editing')}</Heading>
        <Paragraph>
          {t(
            'تصویر واقعی انتخاب کنید و با دکمه برش، نسخه ویرایش‌شده را دانلود یا جایگزین کنید.',
            'Choose an actual image and use the crop button to download or replace it.',
          )}
        </Paragraph>
        <FileDropzone
          locale={locale}
          accept="image/png,image/jpeg,image/webp"
          multiple
          view="gallery"
          value={images}
          onChange={setImages}
        />
      </Surface>
      <Surface>
        <Heading level={3}>
          {t('صف فایل – محاسبه SHA-256', 'File queue – SHA-256')}
        </Heading>
        <FileQueue locale={locale} storageKey="showcase-sha256-v1" />
      </Surface>
      <Surface>
        <Heading level={3}>{t('ضبط رسانه', 'Media recording')}</Heading>
        <MediaRecorderInput
          mode="camera"
          locale={locale}
          onChange={(file) => setMedia(file)}
        />
        <MediaRecorderInput
          mode="microphone"
          locale={locale}
          onChange={(file) => setMedia(file)}
        />
        <MediaRecorderInput
          mode="screen"
          locale={locale}
          onChange={(file) => setMedia(file)}
        />
        {media && (
          <Caption>
            {media.name} · {media.size} B
          </Caption>
        )}
      </Surface>
    </Section>
  );
}
