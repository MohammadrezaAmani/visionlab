import { ExpressionEditor } from './forms/ExpressionEditor';
import { ScheduleGallery } from './forms/ScheduleGallery';
import { EngineeringGallery } from './forms/EngineeringGallery';
import {
  ResponsiveStack,
  SplitLayout,
  SelectableList,
  CollectionState,
  CopyButton,
  ConfirmButton,
} from './ui/Collections';
import { PasswordInput, OtpInput } from './forms/controls';
import { useState, type ReactNode } from 'react';
import { Copy, Plus } from 'lucide-react';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { Textarea } from './ui/Textarea';
import { Checkbox } from './ui/checkbox';
import { SelectField } from './ui/SelectField';
import {
  IconButton,
  LoadingButton,
  SplitButton,
  StatusIndicator,
  SmartImage,
  DescriptionList,
  VirtualList,
  AvatarGroup,
  Grid,
  Stack,
} from './ui/foundation';
import {
  Surface,
  Section,
  Heading,
  Paragraph,
  Caption,
  Tag,
  Counter,
  SegmentedControl,
} from './ui/Content';
import { Badge } from '@/template/shadcn/badge';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/template/shadcn/popover';
import {
  HoverCard,
  HoverCardTrigger,
  HoverCardContent,
} from '@/template/shadcn/hover-card';
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '@/template/shadcn/collapsible';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from './ui/dialog';
import { useConfirm } from './ui/ConfirmProvider';
import { Toggle } from '@/template/shadcn/toggle';
import { ToggleGroup, ToggleGroupItem } from '@/template/shadcn/toggle-group';
import { ScrollArea } from '@/template/shadcn/scroll-area';
import { AspectRatio } from '@/template/shadcn/aspect-ratio';
import { Separator } from '@/template/shadcn/separator';
import './primitive-catalog.css';
type Entry = {
  id: string;
  title: string;
  description: string;
  source: string;
  demo: ReactNode;
};
/** Interactive, source-backed documentation of commonly reused primitives. */
export function PrimitiveCatalog({ locale = 'en' }: { locale?: string }) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b),
    dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
  const [query, setQuery] = useState(''),
    [disabled, setDisabled] = useState(false),
    [invalid, setInvalid] = useState(false),
    [value, setValue] = useState(''),
    [checked, setChecked] = useState(false),
    [choice, setChoice] = useState('a'),
    [toggle, setToggle] = useState('left'),
    [count, setCount] = useState(0),
    [feedback, setFeedback] = useState(''),
    [password, setPassword] = useState(''),
    [otp, setOtp] = useState('');
  const confirm = useConfirm();
  const [listOrder, setListOrder] = useState(['alpha', 'beta', 'gamma']),
    [listSelection, setListSelection] = useState<string[]>([]);
  const variants = [
      'default',
      'secondary',
      'outline',
      'ghost',
      'destructive',
      'link',
    ] as const,
    sizes = [
      'xs',
      'sm',
      'default',
      'lg',
      'icon-xs',
      'icon-sm',
      'icon',
      'icon-lg',
    ] as const;
  const [expression, setExpression] = useState(
      'IF(quantity > 10, quantity * 2, quantity)',
    ),
    [quantity, setQuantity] = useState(12);
  const entries: Entry[] = [
    {
      id: 'expression',
      title: 'ExpressionEditor',
      description: t(
        'عبارت مستقل با متغیرهای مجاز و نتیجه محاسبه‌شده.',
        'Independent typed expressions with explicitly allowed variables and calculated results.',
      ),
      source: `<ExpressionEditor value={expression} onChange={setExpression} variables={{quantity}} />`,
      demo: (
        <Stack>
          <div className="catalog-wrap">
            <Caption>quantity = {quantity}</Caption>
            <Button
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => setQuantity((q) => q + 1)}
            >
              +1
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => setQuantity((q) => q - 1)}
            >
              −1
            </Button>
          </div>
          <ExpressionEditor
            value={expression}
            onChange={setExpression}
            variables={{ quantity }}
            locale={locale}
            disabled={disabled}
            invalid={invalid}
          />
        </Stack>
      ),
    },
    {
      id: 'schedule-selectors',
      title:
        'ZonedDateTime / Recurrence / DateConstraints / Icon / Font / Locale / Autocomplete',
      description: t(
        'زمان‌بندی با منطقه زمانی و انتخابگرهای قابل جست‌وجو.',
        'Timezone-aware scheduling and searchable specialist pickers.',
      ),
      source: `<ZonedDateTimePicker value={date} onChange={setDate} />\n<IconPicker value={icon} onChange={setIcon} />`,
      demo: (
        <ScheduleGallery
          locale={locale}
          disabled={disabled}
          invalid={invalid}
        />
      ),
    },
    {
      id: 'engineering',
      title:
        'CIDR / IPRange / MAC / Matrix / Vector / Fraction / Ratio / Dimension / Clipboard / Email / URL / TransferList',
      description: t(
        'ورودی‌های شبکه، ریاضی و مهندسی با اعتبارسنجی واقعی.',
        'Network, mathematical and engineering inputs with domain validation.',
      ),
      source: `<MatrixInput value={matrix} onChange={setMatrix} />\n<CIDRInput value={cidr} onChange={setCIDR} />`,
      demo: (
        <EngineeringGallery
          locale={locale}
          disabled={disabled}
          invalid={invalid}
        />
      ),
    },
    {
      id: 'button',
      title: 'Button / IconButton',
      description: t(
        'گونه‌ها، اندازه‌ها و وضعیت غیرفعال از هندسه مشترک استفاده می‌کنند.',
        'Variants, sizes and disabled state share the same geometry.',
      ),
      source: `<Button variant="outline" size="sm" onClick={handleClick}>…</Button>`,
      demo: (
        <Stack gap={8}>
          <div className="catalog-wrap">
            {variants.map((variant) => (
              <Button
                key={variant}
                type="button"
                variant={variant}
                disabled={disabled}
                onClick={() => setCount((n) => n + 1)}
              >
                {variant}
              </Button>
            ))}
          </div>
          <div className="catalog-wrap">
            {sizes.map((size) => (
              <Button
                key={size}
                type="button"
                size={size}
                variant="outline"
                aria-label={size}
                title={size}
                disabled={disabled}
                onClick={() => setCount((n) => n + 1)}
              >
                {size.startsWith('icon') ? <Plus size={16} /> : size}
              </Button>
            ))}
            <IconButton
              label={t('افزودن', 'Add')}
              onClick={() => setCount((n) => n + 1)}
              disabled={disabled}
            >
              <Plus size={16} />
            </IconButton>
          </div>
          <Caption>
            {t('تعداد عملیات', 'Actions')}: {count}
          </Caption>
        </Stack>
      ),
    },
    {
      id: 'actions',
      title: 'LoadingButton / SplitButton',
      description: t(
        'اجرای عملیات Promise و مدیریت خطا.',
        'Promise-based actions with error handling.',
      ),
      source: `<LoadingButton run={task} onError={handleError}>Run</LoadingButton>`,
      demo: (
        <div className="catalog-wrap">
          <LoadingButton
            disabled={disabled}
            run={async () => {
              const accepted = await confirm({
                title: t('عملیات آزمایشی', 'Example action'),
                description: t(
                  'شمارنده افزایش یابد؟',
                  'Increment the counter?',
                ),
              });
              if (accepted) setCount((n) => n + 1);
            }}
            onError={(e) => setFeedback(String(e))}
          >
            {t('اجرا', 'Run')}
          </LoadingButton>
          <SplitButton
            disabled={disabled}
            primary={{
              id: 'add',
              label: t('افزودن', 'Add'),
              run: () => setCount((n) => n + 1),
            }}
            actions={[
              {
                id: 'reset',
                label: t('بازنشانی', 'Reset'),
                run: () => setCount(0),
              },
            ]}
            onError={(e) => setFeedback(String(e))}
          />
        </div>
      ),
    },
    {
      id: 'fields',
      title: 'Input / Textarea / SelectField / Checkbox',
      description: t(
        'کنترل‌شده، وضعیت خطا، غیرفعال و RTL.',
        'Controlled values, invalid state, disabled and RTL.',
      ),
      source: `<Input value={value} onChange={e => setValue(e.target.value)} aria-invalid={invalid} />`,
      demo: (
        <Stack>
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label={t('متن', 'Text')}
            placeholder={t('متن', 'Text')}
            aria-invalid={invalid}
            disabled={disabled}
          />
          <Textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label={t('متن بلند', 'Long text')}
            aria-invalid={invalid}
            disabled={disabled}
          />
          <SelectField
            value={choice}
            onChange={setChoice}
            dir={dir}
            label={t('گزینه', 'Option')}
            options={[
              { value: 'a', label: 'A' },
              { value: 'b', label: 'B' },
              { value: 'c', label: 'C', disabled: true },
            ]}
            disabled={disabled}
            invalid={invalid}
          />
          <label className="catalog-wrap">
            <Checkbox
              checked={checked}
              disabled={disabled}
              onCheckedChange={(v) => setChecked(v === true)}
            />
            {t('انتخاب', 'Checked')}
          </label>
        </Stack>
      ),
    },
    {
      id: 'password-otp',
      title: 'PasswordInput / OtpInput',
      description: t(
        'معیارهای رمز، ساخت تصادفی و ورود کد چندرقمی با جای‌گذاری.',
        'Password policy checks, secure generation and segmented OTP with paste.',
      ),
      source: `<PasswordInput value={value} onValueChange={setValue} showStrength showGenerator />\n<OtpInput value={otp} onChange={setOtp} length={6} />`,
      demo: (
        <Stack>
          <PasswordInput
            aria-label={t('رمز عبور', 'Password')}
            locale={locale}
            value={password}
            onValueChange={setPassword}
            disabled={disabled}
            aria-invalid={invalid}
            showStrength
            showGenerator
          />
          <OtpInput
            locale={locale}
            value={otp}
            onChange={setOtp}
            length={6}
            disabled={disabled}
            invalid={invalid}
          />
        </Stack>
      ),
    },
    {
      id: 'indicators',
      title: 'Badge / StatusIndicator / Tag / Counter',
      description: t(
        'وضعیت‌های معنایی و شمارنده.',
        'Semantic states and counters.',
      ),
      source: `<StatusIndicator state="success" label="Ready" />`,
      demo: (
        <div className="catalog-wrap">
          {(['default', 'secondary', 'destructive', 'outline'] as const).map(
            (variant) => (
              <Badge key={variant} variant={variant}>
                {variant}
              </Badge>
            ),
          )}
          {(['success', 'warning', 'error', 'info', 'neutral'] as const).map(
            (state) => (
              <StatusIndicator key={state} state={state} label={state} />
            ),
          )}
          <Tag>{t('برچسب', 'Tag')}</Tag>
          <Counter value={count} locale={locale} max={99} />
        </div>
      ),
    },
    {
      id: 'overlays',
      title: 'Dialog / Popover / HoverCard',
      description: t(
        'پنل‌های تعاملی روی لایه مشترک.',
        'Interactive overlays using the common layer.',
      ),
      source: `<Popover><PopoverTrigger asChild>…</PopoverTrigger><PopoverContent>…</PopoverContent></Popover>`,
      demo: (
        <div className="catalog-wrap">
          <Dialog>
            <DialogTrigger asChild>
              <Button disabled={disabled} variant="outline">
                Dialog
              </Button>
            </DialogTrigger>
            <DialogContent dir={dir}>
              <DialogTitle>{t('نمونه دیالوگ', 'Dialog example')}</DialogTitle>
              <DialogDescription>
                {t(
                  'این پنجره مستقل از هدر است.',
                  'This panel is independent from the header.',
                )}
              </DialogDescription>
              <Input
                aria-label={t('متن', 'Text')}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </DialogContent>
          </Dialog>
          <Popover>
            <PopoverTrigger asChild>
              <Button disabled={disabled} variant="outline">
                Popover
              </Button>
            </PopoverTrigger>
            <PopoverContent style={{ direction: dir }}>
              <Heading level={4}>Popover</Heading>
              <Input
                aria-label={t('متن', 'Text')}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </PopoverContent>
          </Popover>
          <HoverCard>
            <HoverCardTrigger asChild>
              <Button disabled={disabled} variant="outline">
                HoverCard
              </Button>
            </HoverCardTrigger>
            <HoverCardContent style={{ direction: dir }}>
              {t('اطلاعات تکمیلی', 'Supporting information')}
            </HoverCardContent>
          </HoverCard>
        </div>
      ),
    },
    {
      id: 'controls',
      title: 'Toggle / ToggleGroup / SegmentedControl / Collapsible',
      description: t(
        'وضعیت انتخاب و بازشدن واقعی.',
        'Controlled selection and disclosure.',
      ),
      source: `<SegmentedControl value={value} options={options} onChange={setValue} label="View" />`,
      demo: (
        <Stack>
          <Toggle
            pressed={checked}
            onPressedChange={setChecked}
            disabled={disabled}
            aria-label={t('انتخاب', 'Toggle')}
          >
            {t('انتخاب', 'Toggle')}
          </Toggle>
          <ToggleGroup
            type="single"
            value={toggle}
            onValueChange={(v) => {
              if (v) setToggle(v);
            }}
            disabled={disabled}
          >
            <ToggleGroupItem value="left">A</ToggleGroupItem>
            <ToggleGroupItem value="right">B</ToggleGroupItem>
          </ToggleGroup>
          <SegmentedControl
            value={choice}
            onChange={setChoice}
            label={t('نمایش', 'View')}
            disabled={disabled}
            options={[
              { value: 'a', label: 'A' },
              { value: 'b', label: 'B' },
            ]}
          />
          <Collapsible>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="outline" disabled={disabled}>
                {t('باز کردن', 'Expand')}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <Paragraph>
                {t('محتوای قابل جمع شدن', 'Collapsible content')}
              </Paragraph>
            </CollapsibleContent>
          </Collapsible>
        </Stack>
      ),
    },
    {
      id: 'layout',
      title: 'Grid / Stack / Surface / Separator / DescriptionList',
      description: t(
        'طرح واکنش‌گرا با جهت منطقی.',
        'Responsive logical layout.',
      ),
      source: `<Grid minWidth={140}><Surface>…</Surface></Grid>`,
      demo: (
        <Grid minWidth={140}>
          {(['default', 'raised', 'subtle'] as const).map((tone) => (
            <Surface tone={tone} key={tone}>
              <Heading level={4}>{tone}</Heading>
              <Separator />
              <DescriptionList
                items={[{ id: 'mode', term: 'Tone', description: tone }]}
              />
            </Surface>
          ))}
        </Grid>
      ),
    },
    {
      id: 'collections',
      title: 'SelectableList / SplitLayout / CollectionState',
      description: t(
        'انتخاب و ترتیب کنترل‌شده، چیدمان تطبیقی و حالت خالی.',
        'Controlled selection and order, adaptive layout and empty states.',
      ),
      source: `<SelectableList items={items} selected={selected} onSelect={setSelected} onReorder={setOrder} label="Items" upLabel="Up" downLabel="Down" emptyTitle="No items" />`,
      demo: (
        <SplitLayout
          main={
            <SelectableList
              items={listOrder.map((id) => ({ id, label: id }))}
              selected={listSelection}
              onSelect={setListSelection}
              onReorder={setListOrder}
              label={t('فهرست آزمایشی', 'Example list')}
              upLabel={t('بالا', 'Move up')}
              downLabel={t('پایین', 'Move down')}
              emptyTitle={t('خالی', 'Empty')}
              disabled={disabled}
            />
          }
          aside={
            <CollectionState
              title={t('انتخاب‌شده', 'Selected')}
              description={listSelection.join(' / ') || '—'}
              actions={
                <ConfirmButton
                  variant="outline"
                  disabled={disabled || !listSelection.length}
                  confirmation={{
                    title: t('پاک کردن انتخاب', 'Clear selection'),
                    description: t(
                      'انتخاب‌ها پاک شوند؟',
                      'Clear selected items?',
                    ),
                  }}
                  run={() => setListSelection([])}
                  onError={(e) => setFeedback(String(e))}
                >
                  {t('پاک کردن', 'Clear')}
                </ConfirmButton>
              }
            />
          }
        />
      ),
    },
    {
      id: 'responsive-copy',
      title: 'ResponsiveStack / CopyButton',
      description: t(
        'چیدمان متناسب با عرض ظرف و کپی واقعی با بازخورد.',
        'Container-responsive layout and real clipboard feedback.',
      ),
      source: `<ResponsiveStack><Input … /><CopyButton text={value} label="Copy" copiedLabel="Copied" errorLabel="Failed" /></ResponsiveStack>`,
      demo: (
        <ResponsiveStack>
          <Input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label={t('متن', 'Text')}
            disabled={disabled}
          />
          <CopyButton
            text={value}
            label={t('کپی', 'Copy')}
            copiedLabel={t('کپی شد', 'Copied')}
            errorLabel={t('خطا', 'Failed')}
            disabled={disabled || !value}
            variant="outline"
          />
        </ResponsiveStack>
      ),
    },
    {
      id: 'media',
      title: 'SmartImage / AvatarGroup / AspectRatio',
      description: t('Fallback و نسبت تصویر.', 'Fallback and aspect ratio.'),
      source: `<SmartImage alt="Illustration" aspectRatio={16/9} fallback={…} />`,
      demo: (
        <Grid minWidth={120}>
          <AspectRatio ratio={16 / 9}>
            <SmartImage
              alt={t('تصویر نمونه', 'Example image')}
              fallback={<span>16:9</span>}
            />
          </AspectRatio>
          <AvatarGroup
            items={[
              { id: 'a', name: 'UI' },
              { id: 'b', name: 'DS' },
              { id: 'c', name: 'UX' },
            ]}
            maxVisible={2}
          />
        </Grid>
      ),
    },
    {
      id: 'lists',
      title: 'VirtualList / ScrollArea',
      description: t(
        'فهرست مجازی با شمارش عددی برای آزمون رندر؛ داده نمایشی.',
        'Virtualized numeric fixture to exercise rendering.',
      ),
      source: `<VirtualList items={items} getKey={item => item.id} renderItem={renderItem} label="Items" />`,
      demo: (
        <Grid minWidth={180}>
          <VirtualList
            items={Array.from({ length: 1000 }, (_, i) => i + 1)}
            getKey={(n) => String(n)}
            renderItem={(n) => <div className="catalog-list-row">{n}</div>}
            height={180}
            label={t('فهرست آزمایشی', 'Test list')}
          />
          <ScrollArea className="h-44">
            <Paragraph>{t('متن قابل اسکرول', 'Scrollable content')}</Paragraph>
            {Array.from({ length: 15 }, (_, i) => (
              <Paragraph key={i} tone="muted">
                {i + 1}
              </Paragraph>
            ))}
          </ScrollArea>
        </Grid>
      ),
    },
  ];
  return (
    <Section
      title={t('کاتالوگ تعاملی', 'Interactive catalog')}
      description={t(
        'نمونه‌های واقعی کامپوننت‌ها، Props و کد مصرف.',
        'Live components, props and usage examples.',
      )}
    >
      <div className="catalog-toolbar">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('جست‌وجوی نام کامپوننت', 'Search component name')}
          aria-label={t('جست‌وجو', 'Search')}
        />
        <label>
          <Checkbox
            checked={disabled}
            onCheckedChange={(v) => setDisabled(v === true)}
          />
          {t('غیرفعال', 'Disabled')}
        </label>
        <label>
          <Checkbox
            checked={invalid}
            onCheckedChange={(v) => setInvalid(v === true)}
          />
          {t('خطا', 'Invalid')}
        </label>
      </div>
      {feedback && <p role="status">{feedback}</p>}
      {entries
        .filter((e) =>
          `${e.title} ${e.description}`
            .toLocaleLowerCase()
            .includes(query.trim().toLocaleLowerCase()),
        )
        .map((entry) => (
          <Surface key={entry.id} className="catalog-entry">
            <header>
              <Heading level={3}>{entry.title}</Heading>
              <Caption>{entry.description}</Caption>
            </header>
            <div className="catalog-demo">{entry.demo}</div>
            <div className="catalog-code">
              <pre dir="ltr">{entry.source}</pre>
              <IconButton
                label={t('کپی کد', 'Copy code')}
                variant="ghost"
                onClick={() => {
                  void navigator.clipboard.writeText(entry.source).then(
                    () => setFeedback(t('کد کپی شد', 'Code copied')),
                    (e) => setFeedback(String(e)),
                  );
                }}
              >
                <Copy size={15} />
              </IconButton>
            </div>
          </Surface>
        ))}
    </Section>
  );
}
