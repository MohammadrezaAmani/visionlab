import { RemoteTableLab } from './data/RemoteTableLab';
import { mergeGridScope, type GridColumn } from './data/grid-model';
import { TreeEditor } from './ui/TreeEditor';
import { indexTree } from './forms/tree-edit';
import type { TreeOption } from './forms/hierarchy';
import { PrimitiveCatalog } from './PrimitiveCatalog';
import { DataGrid } from './data/DataGrid';
import { TreeTable } from './data/TreeTable';
import { useCallback } from 'react';
import { planImport, type MergeMode } from './data/import-model';
import { FormBuilder } from './forms/FormBuilder';
import { FoundationGallery, SpecialInputGallery } from './ComponentGallery';
import { ActionButton } from '@/template/ui/action-button';
import { Slider } from '@/template/shadcn/slider';
import { useMemo, useState } from 'react';
import {
  Box,
  Check,
  CircleHelp,
  ClipboardList,
  Copy,
  FilePlus2,
  Grid2x2,
  Layers3,
  Pencil,
  Table2,
  Trash2,
} from 'lucide-react';
import { z } from 'zod';
import { Button } from '@/template/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/template/shadcn/dialog';
import { DirectionProvider } from '@/template/shadcn/direction';
import { Badge } from '@/template/shadcn/badge';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/template/shadcn/card';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/template/shadcn/accordion';
import { Avatar, AvatarFallback } from '@/template/shadcn/avatar';
import { Switch } from '@/template/shadcn/switch';
import { Progress } from '@/template/shadcn/progress';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/template/shadcn/tooltip';
import { Skeleton } from '@/template/shadcn/skeleton';
import { DataTable, type TableColumn, type BulkAction } from './data/DataTable';
import { PivotTable } from './data/PivotTable';
import { MultiPropertyGrid, type Property } from './data/PropertyGrid';
import { SearchSelect } from './forms/controls';
import { WorkbookEditor } from './data/Workbook';
import { SchemaForm, type FormStep, type FormValues } from './forms/SchemaForm';
import { parseDecimal } from './forms/model';
import { StatusIndicator } from './ui/foundation';
import './template.css';
const key = 'frontend-template.showcase.records.v1';
const schema = z
  .object({
    title: z.string().trim().min(1),
    category: z.enum(['document', 'media', 'data', 'other']),
    status: z.enum(['active', 'paused', 'complete']),
    amount: z.number().finite().nonnegative(),
    due: z
      .string()
      .refine(
        (s) =>
          s === '' ||
          (/^\d{4}-\d{2}-\d{2}$/.test(s) &&
            !Number.isNaN(Date.parse(s)) &&
            new Date(s).toISOString().slice(0, 10) === s),
      ),
    notes: z.string(),
    tags: z.array(z.string()),
    notify: z.boolean(),
    email: z.string(),
  })
  .superRefine((row, ctx) => {
    if (row.notify && !z.email().safeParse(row.email).success)
      ctx.addIssue({
        code: 'custom',
        path: ['email'],
        message: 'Invalid email',
      });
  });
const persisted = z.array(z.intersection(schema, z.object({ id: z.uuid() })));
type RecordRow = z.infer<typeof persisted>[number];
const defaults: FormValues = {
  title: '',
  category: 'document',
  status: 'active',
  amount: 0,
  due: '',
  notes: '',
  tags: [],
  notify: false,
  email: '',
};
function load(): {
  records: RecordRow[];
  error: string;
} {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { records: [], error: '' };
    const parsed = persisted.safeParse(JSON.parse(raw));
    if (!parsed.success)
      return {
        records: [],
        error:
          'Stored records do not match the schema. Existing data has not been overwritten.',
      };
    return { records: parsed.data, error: '' };
  } catch (e) {
    return { records: [], error: String(e) };
  }
}
function Basics({ locale }: { locale: string }) {
  const fa = locale.startsWith('fa'),
    t = (a: string, b: string) => (fa ? a : b);
  const [enabled, setEnabled] = useState(true),
    [value, setValue] = useState(45),
    [count, setCount] = useState(0);
  return (
    <div className="tpl-base-grid">
      <article>
        <h3>{t('دکمه‌ها و حالت‌ها', 'Buttons & states')}</h3>
        <div className="tpl-row">
          <Button type="button" onClick={() => setCount((c) => c + 1)}>
            <Check size={15} />
            {t('اقدام', 'Action')}
          </Button>
          <Button variant="outline" type="button" onClick={() => setCount(0)}>
            {t('بازنشانی', 'Reset')}
          </Button>
          <Button disabled>{t('غیرفعال', 'Disabled')}</Button>
        </div>
        <span>
          {t('تعداد کلیک', 'Clicks')}: {count}
        </span>
      </article>
      <article>
        <h3>{t('وضعیت و نشان', 'Status & badges')}</h3>
        <div className="tpl-row">
          <Avatar>
            <AvatarFallback>UI</AvatarFallback>
          </Avatar>
          <Badge>{t('فعال', 'Active')}</Badge>
          <Badge variant="outline">{t('نسخه آزمایشی', 'Preview')}</Badge>
          <StatusIndicator
            state={enabled ? 'success' : 'neutral'}
            label={enabled ? t('آماده', 'Ready') : t('غیرفعال', 'Disabled')}
          />
        </div>
        <label className="tpl-row">
          <Switch checked={enabled} onCheckedChange={setEnabled} />
          {enabled ? t('روشن', 'Enabled') : t('خاموش', 'Disabled')}
        </label>
      </article>
      <article>
        <h3>{t('پیشرفت', 'Progress')}</h3>
        <Progress value={value} />
        <Slider
          aria-label={t('مقدار پیشرفت', 'Progress value')}
          min={0}
          max={100}
          value={[value]}
          onValueChange={(v) => setValue(v[0] ?? 0)}
        />
        <small>{value}%</small>
      </article>
      <article>
        <h3>{t('توضیحات و بازشونده', 'Tooltip & accordion')}</h3>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="outline">
                <CircleHelp size={16} />
                {t('راهنما', 'Help')}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {t('اطلاعات تکمیلی کامپوننت', 'Additional component information')}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <Accordion type="single" collapsible>
          <AccordionItem value="info">
            <AccordionTrigger>{t('جزئیات', 'Details')}</AccordionTrigger>
            <AccordionContent>
              {t(
                'این اجزا از رجیستری رسمی نصب می‌شوند.',
                'These primitives are installed from the official registry.',
              )}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </article>
      <article>
        <h3>{t('کارت و اسکلت', 'Card & skeleton')}</h3>
        <Card>
          <CardHeader>
            <CardTitle>{t('کارت اطلاعات', 'Information card')}</CardTitle>
          </CardHeader>
          <CardContent>
            {enabled ? (
              <span>{t('محتوای آماده', 'Content ready')}</span>
            ) : (
              <>
                <Skeleton className="h-4 w-full" />
                <Skeleton className="mt-2 h-4 w-2/3" />
              </>
            )}
          </CardContent>
        </Card>
      </article>
    </div>
  );
}
export default function Showcase({ locale = 'en' }: { locale?: string }) {
  const fa = locale.startsWith('fa'),
    t = (a: string, b: string) => (fa ? a : b);
  const [initial] = useState(load);
  const [records, setRecords] = useState(initial.records);
  const [error, setError] = useState(initial.error);
  const [tab, setTab] = useState<
    | 'records'
    | 'form'
    | 'base'
    | 'inputs'
    | 'builder'
    | 'pivot'
    | 'sheet'
    | 'properties'
    | 'grid'
    | 'tree'
    | 'remote'
  >('records');
  const [selectedRecords, setSelectedRecords] = useState<string[]>([]);
  const [hierarchy, setHierarchy] = useState<{
    nodes: TreeOption[];
    error: string;
  }>(() => {
    try {
      const raw = JSON.parse(
        localStorage.getItem('frontend-template.hierarchy.v1') ?? '[]',
      );
      if (!Array.isArray(raw)) throw new Error('Invalid hierarchy');
      indexTree(raw);
      return { nodes: raw, error: '' };
    } catch (e) {
      return { nodes: [], error: String(e) };
    }
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingRecord = records.find((row) => row.id === editingId);
  const categoryOptions = useMemo(
    () => [
      { value: 'document', label: t('سند', 'Document') },
      { value: 'media', label: t('رسانه', 'Media') },
      { value: 'data', label: t('داده', 'Data') },
      { value: 'other', label: t('سایر', 'Other') },
    ],
    [fa],
  );
  const statusOptions = useMemo(
    () => [
      { value: 'active', label: t('فعال', 'Active') },
      { value: 'paused', label: t('متوقف', 'Paused') },
      { value: 'complete', label: t('تکمیل‌شده', 'Complete') },
    ],
    [fa],
  );
  const category = (v: string) =>
      categoryOptions.find((x) => x.value === v)?.label ?? v,
    status = (v: string) =>
      statusOptions.find((x) => x.value === v)?.label ?? v;
  const formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  function commit(next: RecordRow[]) {
    if (initial.error)
      throw new Error(
        t(
          'ابتدا مشکل داده‌های ذخیره‌شده را برطرف کنید.',
          'Resolve the storage error before changing records.',
        ),
      );
    const checked = persisted.parse(next);
    localStorage.setItem(key, JSON.stringify(checked));
    setRecords(checked);
    setError('');
  }
  const columns = useMemo<TableColumn<RecordRow>[]>(
    () => [
      {
        id: 'title',
        accessorKey: 'title',
        header: t('عنوان', 'Title'),
        meta: { label: t('عنوان', 'Title'), filter: 'text', cardRole: 'title' },
        size: 240,
        cell: ({ getValue }) => <strong>{String(getValue())}</strong>,
      },
      {
        id: 'category',
        accessorKey: 'category',
        header: t('دسته‌بندی', 'Category'),
        meta: {
          label: t('دسته‌بندی', 'Category'),
          filter: 'set',
          editor: 'select',
          options: categoryOptions,
        },
        cell: ({ row }) => category(row.original.category),
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: t('وضعیت', 'Status'),
        meta: {
          label: t('وضعیت', 'Status'),
          filter: 'set',
          editor: 'select',
          options: statusOptions,
        },
        cell: ({ row }) => (
          <span className="tpl-badge" data-status={row.original.status}>
            {status(row.original.status)}
          </span>
        ),
      },
      {
        id: 'amount',
        accessorKey: 'amount',
        header: t('مقدار', 'Amount'),
        meta: {
          label: t('مقدار', 'Amount'),
          filter: 'number',
          editor: 'number',
        },
        aggregationFn: 'sum',
        aggregatedCell: ({ getValue }) => formatter.format(Number(getValue())),
        cell: ({ getValue }) => formatter.format(Number(getValue())),
      },
      {
        id: 'due',
        accessorKey: 'due',
        header: t('تاریخ', 'Date'),
        meta: { label: t('تاریخ', 'Date'), filter: 'date', editor: 'date' },
        cell: ({ getValue }) =>
          getValue()
            ? new Intl.DateTimeFormat(locale, {
                dateStyle: 'medium',
                timeZone: 'UTC',
              }).format(new Date(String(getValue())))
            : '—',
      },
      {
        id: 'notes',
        accessorKey: 'notes',
        header: t('توضیحات', 'Notes'),
        meta: {
          label: t('توضیحات', 'Notes'),
          filter: 'text',
          cardRole: 'wide',
        },
        size: 240,
      },
    ],
    [locale, categoryOptions, statusOptions],
  );
  const editColumns = ['title', 'category', 'status', 'amount', 'due', 'notes'];
  function writeRecord(row: RecordRow, id: string, value: string): RecordRow {
    if (!editColumns.includes(id)) throw new Error('Read-only column');
    return {
      ...row,
      [id]: id === 'amount' ? (parseDecimal(value) ?? NaN) : value,
    };
  }
  const treeRoots = useMemo(
    () =>
      categoryOptions.map((o) => ({
        id: `group:${o.value}`,
        title: o.label,
        category: o.value,
        amount: records
          .filter((r) => r.category === o.value)
          .reduce((a, r) => a + r.amount, 0),
        group: true,
      })),
    [records, categoryOptions],
  );
  const treeId = useCallback((row: { id: string }) => row.id, []);
  const loadTree = useCallback(
    async (
      row: { id: string; category: string; group: boolean },
      cursor: string | null,
      signal: AbortSignal,
    ) => {
      signal.throwIfAborted();
      const matches = records.filter((r) => r.category === row.category),
        start = cursor === null ? 0 : Number(cursor),
        end = start + 25;
      if (!Number.isSafeInteger(start) || start < 0 || start > matches.length)
        throw new Error('Invalid tree cursor');
      return {
        rows: matches.slice(start, end).map((r) => ({
          id: r.id,
          title: r.title,
          category: r.category,
          amount: r.amount,
          group: false,
        })),
        nextCursor: end < matches.length ? String(end) : null,
      };
    },
    [records],
  );
  const steps: FormStep[] = [
    {
      id: 'record',
      title: t('اطلاعات اصلی', 'Record details'),
      fields: [
        {
          name: 'title',
          type: 'text',
          label: t('عنوان', 'Title'),
          required: true,
          placeholder: t('عنوان رکورد', 'Record title'),
        },
        {
          name: 'category',
          type: 'select',
          label: t('دسته‌بندی', 'Category'),
          options: categoryOptions,
          required: true,
        },
        {
          name: 'status',
          type: 'radio',
          label: t('وضعیت', 'Status'),
          options: statusOptions,
        },
        {
          name: 'amount',
          type: 'number',
          label: t('مقدار', 'Amount'),
          min: 0,
          step: 1,
          required: true,
        },
        { name: 'due', type: 'date', label: t('تاریخ', 'Date') },
        { name: 'tags', type: 'tags', label: t('برچسب‌ها', 'Tags') },
        {
          name: 'notes',
          type: 'textarea',
          label: t('توضیحات', 'Notes'),
          wide: true,
        },
      ],
    },
    {
      id: 'preferences',
      title: t('تنظیمات رکورد', 'Record preferences'),
      fields: [
        {
          name: 'notify',
          type: 'switch',
          label: t('ثبت ترجیح اعلان', 'Store notification preference'),
          description: t(
            'فقط به عنوان داده ذخیره می‌شود؛ ارسال ایمیل در این محیط فعال نیست.',
            'Stored as data only; this local example does not send email.',
          ),
        },
        {
          name: 'email',
          type: 'email',
          label: t('ایمیل', 'Email'),
          required: true,
          visible: (v) => v.notify === true,
        },
      ],
    },
  ];
  function importPlan(mapped: Record<string, string>[], mode: MergeMode) {
    return planImport(
      records,
      mapped,
      mode,
      (row) => row.title,
      (row) => row.title?.trim() ?? '',
      (row, previous) => {
        const values: FormValues = { ...defaults, ...previous, ...row };
        if (Object.hasOwn(row, 'amount'))
          values.amount = parseDecimal(row.amount ?? '') ?? null;
        if (
          typeof values.due === 'string' &&
          values.due.endsWith('T00:00:00.000Z')
        )
          values.due = values.due.slice(0, 10);
        const parsed = schema.safeParse(values);
        if (!parsed.success)
          throw new Error(
            parsed.error.issues
              .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
              .join('; '),
          );
        return { ...parsed.data, id: previous?.id ?? crypto.randomUUID() };
      },
    );
  }
  async function importRecords(
    mapped: Record<string, string>[],
    mode: MergeMode,
  ) {
    commit(importPlan(mapped, mode).records);
  }
  return (
    <DirectionProvider dir={/^(fa|ar|he|ur)/.test(locale) ? 'rtl' : 'ltr'}>
      <div
        className="tpl-showcase"
        dir={/^(fa|ar|he|ur)/.test(locale) ? 'rtl' : 'ltr'}
      >
        <header className="tpl-hero">
          <div>
            <span className="tpl-eyebrow">FRONTEND / DESIGN SYSTEM</span>
            <h1>{t('آزمایشگاه تمپلیت', 'Template Lab')}</h1>
            <p>
              {t(
                'محیط مستقل بررسی کامپوننت‌های پایه، فرم‌های چندمرحله‌ای و مدیریت داده. رکوردها توسط خود شما ساخته و در همین مرورگر ذخیره می‌شوند.',
                'Explore foundational components, multi-step forms and data management. Records you create are stored locally in this browser.',
              )}
            </p>
          </div>
          <div className="tpl-metrics">
            <div className="tpl-metric">
              <strong>{formatter.format(records.length)}</strong>
              <small>{t('رکورد محلی', 'Local records')}</small>
            </div>
            <div className="tpl-metric">
              <strong>
                {formatter.format(
                  records.filter((r) => r.status === 'active').length,
                )}
              </strong>
              <small>{t('فعال', 'Active')}</small>
            </div>
          </div>
        </header>
        <nav
          className="tpl-nav"
          aria-label={t('بخش‌های آزمایشگاه', 'Lab sections')}
        >
          {(
            [
              {
                id: 'records',
                icon: Table2,
                label: t('جدول داده', 'Data table'),
              },
              {
                id: 'remote',
                icon: Table2,
                label: t('داده سرور', 'Remote data'),
              },
              {
                id: 'grid',
                icon: Grid2x2,
                label: t('ویرایش گروهی', 'Data grid'),
              },
              {
                id: 'tree',
                icon: Layers3,
                label: t('جدول درختی', 'Tree table'),
              },
              {
                id: 'form',
                icon: FilePlus2,
                label: t('فرم ثبت', 'Schema form'),
              },
              { id: 'base', icon: Box, label: t('کامپوننت‌ها', 'Primitives') },
              {
                id: 'inputs',
                icon: ClipboardList,
                label: t('ورودی‌ها', 'Inputs'),
              },
              {
                id: 'builder',
                icon: FilePlus2,
                label: t('فرم‌ساز', 'Form builder'),
              },
              { id: 'pivot', icon: Layers3, label: t('تحلیل گروهی', 'Pivot') },
              { id: 'sheet', icon: Grid2x2, label: t('کاربرگ', 'Worksheet') },
              {
                id: 'properties',
                icon: ClipboardList,
                label: t('خصوصیات', 'Properties'),
              },
            ] as const
          ).map((item) => (
            <ActionButton
              type="button"
              key={item.id}
              aria-current={tab === item.id ? 'page' : undefined}
              data-active={tab === item.id}
              onClick={() => setTab(item.id)}
            >
              <item.icon size={17} />
              {item.label}
            </ActionButton>
          ))}
        </nav>
        {error && (
          <div className="tpl-error" role="alert">
            {error}
          </div>
        )}
        {tab === 'remote' && <RemoteTableLab locale={locale} />}
        {tab === 'builder' && (
          <FormBuilder
            locale={locale}
            persistenceKey="frontend-template.showcase.builder.v1"
          />
        )}
        {tab === 'records' && (
          <section className="tpl-section">
            <header className="tpl-section-heading">
              <div>
                <h2>{t('مدیریت رکوردها', 'Record management')}</h2>
                <p>
                  {t(
                    'جستجو، فیلتر، ویرایش درجا، ورود و خروجی داده',
                    'Search, filter, edit in place, import and export records',
                  )}
                </p>
              </div>
              <Button type="button" onClick={() => setTab('form')}>
                <FilePlus2 size={17} />
                {t('رکورد جدید', 'New record')}
              </Button>
            </header>
            <DataTable<RecordRow>
              data={records}
              columns={columns}
              getRowId={(r) => r.id}
              locale={locale}
              persistenceKey="frontend-template.showcase.table.v1"
              virtual
              getRowLabel={(row) => row.title}
              rowActions={(row) => [
                {
                  id: 'edit',
                  label: t('ویرایش رکورد', 'Edit record'),
                  icon: <Pencil size={16} />,
                  primary: true,
                  onRun: (current) => setEditingId(current.id),
                },
                {
                  id: 'duplicate',
                  label: t('ایجاد نسخه مشابه', 'Duplicate record'),
                  icon: <Copy size={16} />,
                  successMessage: t(
                    'نسخه جدید رکورد ایجاد شد.',
                    'Record duplicated.',
                  ),
                  onRun: (current) =>
                    commit([
                      ...records,
                      { ...current, id: crypto.randomUUID() },
                    ]),
                },
                {
                  id: 'delete',
                  label: t('حذف رکورد', 'Delete record'),
                  icon: <Trash2 size={16} />,
                  destructive: true,
                  confirmation: {
                    title: t('حذف رکورد', 'Delete record'),
                    description: t(
                      `رکورد «${row.title}» برای همیشه از این مرورگر حذف شود؟`,
                      `Permanently delete “${row.title}” from this browser?`,
                    ),
                    confirmLabel: t('حذف', 'Delete'),
                  },
                  successMessage: t('رکورد حذف شد.', 'Record deleted.'),
                  onRun: (current) =>
                    commit(records.filter((item) => item.id !== current.id)),
                },
              ]}
              editableColumns={editColumns}
              onEdit={async (row, id, value) => {
                const next = persisted.element.parse(
                  writeRecord(row, id, value),
                );
                commit(mergeGridScope(records, [row], [next], (r) => r.id));
              }}
              batchEdit={{
                write: writeRecord,
                validate: (row) => persisted.element.parse(row),
                onCommit: (before, after) =>
                  commit(mergeGridScope(records, before, after, (r) => r.id)),
              }}
              importPolicy={{
                matchColumn: 'title',
                matchLabel: t('عنوان یکتا', 'Unique title'),
                preview: importPlan,
              }}
              onImport={importRecords}
              bulkActions={statusOptions.map<BulkAction<RecordRow>>(
                (option) => ({
                  id: `status:${option.value}`,
                  label: t('تغییر وضعیت به ', 'Set status to ') + option.label,
                  disabled: (target) =>
                    target.kind === 'query' ||
                    target.rows.every((row) => row.status === option.value),
                  onRun: (target) => {
                    if (target.kind !== 'rows')
                      throw new Error(
                        t('انتخاب معتبر نیست', 'Invalid selection'),
                      );
                    const ids = new Set(target.rows.map((row) => row.id));
                    commit(
                      records.map((row) =>
                        ids.has(row.id)
                          ? persisted.element.parse({
                              ...row,
                              status: option.value,
                            })
                          : row,
                      ),
                    );
                  },
                  successMessage: t(
                    'وضعیت رکوردهای انتخابی تغییر کرد.',
                    'Selected records updated.',
                  ),
                }),
              )}
              bulkLabel={t('حذف انتخاب‌شده‌ها', 'Delete selected')}
              bulkConfirmation={{
                title: t('حذف رکوردهای انتخاب‌شده', 'Delete selected records'),
                description: t(
                  'رکوردهای انتخاب‌شده برای همیشه از این مرورگر حذف شوند؟',
                  'Permanently delete the selected records from this browser?',
                ),
                confirmLabel: t('حذف', 'Delete'),
              }}
              onBulkAction={async (rows) => {
                const ids = new Set(rows.map((r) => r.id));
                commit(records.filter((r) => !ids.has(r.id)));
              }}
            />
          </section>
        )}
        <Dialog
          open={!!editingRecord}
          onOpenChange={(open) => {
            if (!open) setEditingId(null);
          }}
        >
          {editingRecord && (
            <DialogContent
              dir={/^(fa|ar|he|ur)/.test(locale) ? 'rtl' : 'ltr'}
              className="tpl-select-dialog tpl-record-edit-dialog"
              onInteractOutside={(event) => event.preventDefault()}
            >
              <DialogTitle>{t('ویرایش رکورد', 'Edit record')}</DialogTitle>
              <DialogDescription>{editingRecord.title}</DialogDescription>
              <SchemaForm
                key={editingRecord.id}
                schema={schema}
                defaultValues={editingRecord}
                steps={steps}
                locale={locale}
                submitLabel={t('ذخیره تغییرات', 'Save changes')}
                onSubmit={(values) => {
                  const validated = schema.parse(values);
                  const id = editingRecord.id;
                  if (!records.some((row) => row.id === id))
                    throw new Error(
                      t('رکورد دیگر وجود ندارد.', 'Record no longer exists.'),
                    );
                  commit(
                    records.map((row) =>
                      row.id === id ? { ...validated, id } : row,
                    ),
                  );
                  setEditingId(null);
                }}
              />
            </DialogContent>
          )}
        </Dialog>
        {tab === 'form' && (
          <section className="tpl-section">
            <header className="tpl-section-heading">
              <div>
                <h2>{t('فرم ثبت رکورد', 'Create a record')}</h2>
                <p>
                  {t(
                    'اعتبارسنجی، پیش‌نویس، وابستگی فیلدها و تاریخچه تغییرات',
                    'Validation, draft, conditional fields and edit history',
                  )}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTab('records')}
              >
                <ClipboardList size={16} />
                {t('مشاهده رکوردها', 'View records')}
              </Button>
            </header>
            <SchemaForm
              schema={schema}
              defaultValues={defaults}
              locale={locale}
              steps={steps}
              draft={{
                key: 'frontend-template.showcase.draft',
                version: 1,
                include: [
                  'title',
                  'category',
                  'status',
                  'amount',
                  'due',
                  'notes',
                  'tags',
                  'notify',
                ],
              }}
              onSubmit={async (values) => {
                const row = schema.parse(values);
                commit([...records, { ...row, id: crypto.randomUUID() }]);
              }}
              submitLabel={t('ثبت رکورد', 'Create record')}
              presets={[
                {
                  id: 'document',
                  label: t('سند', 'Document'),
                  values: { ...defaults, category: 'document' },
                },
                {
                  id: 'data',
                  label: t('داده', 'Data'),
                  values: { ...defaults, category: 'data' },
                },
              ]}
            />
          </section>
        )}
        {tab === 'grid' && (
          <DataGrid<RecordRow>
            data={records}
            getRowId={(row) => row.id}
            locale={locale}
            onCommit={(after, before) =>
              commit(mergeGridScope(records, before, after, (row) => row.id))
            }
            validate={(row) => persisted.element.parse(row)}
            columns={columns.map<GridColumn<RecordRow>>((c) => ({
              id: c.id,
              label: c.meta?.label ?? c.id,
              editor: c.meta?.editor,
              options: c.meta?.options,
              read: (row) => String(row[c.id as keyof RecordRow] ?? ''),
              write: editColumns.includes(c.id)
                ? (row, value) => writeRecord(row, c.id, value)
                : undefined,
            }))}
          />
        )}
        {tab === 'tree' && (
          <>
            <TreeTable
              data={treeRoots}
              locale={locale}
              getRowId={treeId}
              hasChildren={(row) => row.group}
              loadChildPage={loadTree}
              columns={[
                {
                  id: 'title',
                  accessorKey: 'title',
                  header: t('عنوان', 'Title'),
                  meta: { label: t('عنوان', 'Title') },
                },
                {
                  id: 'amount',
                  accessorKey: 'amount',
                  header: t('مقدار', 'Amount'),
                  meta: { label: t('مقدار', 'Amount') },
                },
              ]}
            />
            <section className="tpl-section">
              <h2>{t('ویرایش ساختار درختی', 'Hierarchy editor')}</h2>
              {hierarchy.error && <p role="alert">{hierarchy.error}</p>}
              <TreeEditor
                locale={locale}
                nodes={hierarchy.nodes}
                readOnly={!!hierarchy.error}
                onChange={(nodes) => {
                  indexTree(nodes);
                  localStorage.setItem(
                    'frontend-template.hierarchy.v1',
                    JSON.stringify(nodes),
                  );
                  setHierarchy({ nodes, error: '' });
                }}
              />
            </section>
          </>
        )}
        {tab === 'base' && (
          <section className="tpl-section">
            <h2>{t('کامپوننت‌های پایه', 'Foundation components')}</h2>
            <Basics locale={locale} />
            <FoundationGallery locale={locale} />
            <PrimitiveCatalog locale={locale} />
          </section>
        )}
        {tab === 'inputs' && <SpecialInputGallery locale={locale} />}
        {tab === 'pivot' && (
          <section className="tpl-section">
            <header className="tpl-section-heading">
              <div>
                <h2>{t('جدول محوری', 'Pivot table')}</h2>
                <p>
                  {t(
                    'تحلیل چندبعدی رکوردهای ثبت‌شده با چند محاسبه، مجموع کل و مشاهده رکوردهای تشکیل‌دهنده',
                    'Analyze actual records across multiple dimensions and measures, with totals and drill-down',
                  )}
                </p>
              </div>
            </header>
            <PivotTable
              storageKey="youtv.template.pivot-analysis.v1"
              data={records}
              dimensions={[
                {
                  id: 'category',
                  label: t('دسته‌بندی', 'Category'),
                  value: (r) => category(r.category),
                },
                {
                  id: 'status',
                  label: t('وضعیت', 'Status'),
                  value: (r) => status(r.status),
                },
                {
                  id: 'due',
                  label: t('تاریخ', 'Date'),
                  value: (r) => r.due,
                  kind: 'date',
                },
                {
                  id: 'amount-bin',
                  label: t('بازه مقدار', 'Amount group'),
                  value: (r) => String(r.amount),
                  kind: 'number',
                },
              ]}
              measures={[
                {
                  id: 'amount',
                  label: t('مقدار', 'Amount'),
                  value: (r) => r.amount,
                },
              ]}
              locale={locale}
            />
          </section>
        )}
        {tab === 'properties' && (
          <section className="tpl-section">
            <h2>{t('ویرایش خصوصیات رکوردها', 'Record properties')}</h2>
            <SearchSelect
              multiple
              locale={locale}
              options={records.map((r) => ({ value: r.id, label: r.title }))}
              value={selectedRecords}
              onChange={setSelectedRecords}
            />
            {(() => {
              const selected = records.filter((r) =>
                selectedRecords.includes(r.id),
              );
              if (!selected.length)
                return (
                  <div className="tpl-empty">
                    {t(
                      'یک یا چند رکورد انتخاب کنید',
                      'Select one or more records',
                    )}
                  </div>
                );
              const describe = (row: RecordRow): Property[] => [
                {
                  id: 'title',
                  label: t('عنوان', 'Title'),
                  group: t('اطلاعات', 'Details'),
                  type: 'text',
                  value: row.title,
                },
                {
                  id: 'category',
                  label: t('دسته‌بندی', 'Category'),
                  group: t('اطلاعات', 'Details'),
                  type: 'select',
                  value: row.category,
                  options: categoryOptions,
                },
                {
                  id: 'status',
                  label: t('وضعیت', 'Status'),
                  group: t('اطلاعات', 'Details'),
                  type: 'select',
                  value: row.status,
                  options: statusOptions,
                },
                {
                  id: 'amount',
                  label: t('مقدار', 'Amount'),
                  group: t('اطلاعات', 'Details'),
                  type: 'number',
                  value: row.amount,
                  min: 0,
                  defaultValue: 0,
                },
                {
                  id: 'notes',
                  label: t('توضیحات', 'Notes'),
                  group: t('اطلاعات', 'Details'),
                  type: 'field',
                  field: { type: 'textarea' },
                  schema: z.string(),
                  value: row.notes,
                  defaultValue: '',
                },
                {
                  id: 'due',
                  label: t('تاریخ', 'Date'),
                  group: t('اطلاعات', 'Details'),
                  type: 'field',
                  field: { type: 'date' },
                  schema: z
                    .string()
                    .refine(
                      (s) =>
                        s === '' ||
                        (/^\d{4}-\d{2}-\d{2}$/.test(s) &&
                          !Number.isNaN(Date.parse(s)) &&
                          new Date(s).toISOString().slice(0, 10) === s),
                    ),
                  value: row.due,
                  defaultValue: '',
                },
                {
                  id: 'tags',
                  label: t('برچسب‌ها', 'Tags'),
                  group: t('اطلاعات', 'Details'),
                  type: 'field',
                  field: { type: 'tags' },
                  schema: z.array(z.string()),
                  value: row.tags,
                  defaultValue: [],
                },
                {
                  id: 'notify',
                  label: t('ترجیح اعلان', 'Notification preference'),
                  group: t('تنظیمات', 'Settings'),
                  type: 'boolean',
                  value: row.notify,
                },
                {
                  id: 'email',
                  label: t('ایمیل', 'Email'),
                  group: t('تنظیمات', 'Settings'),
                  type: 'field',
                  field: { type: 'email' },
                  schema: z.string().email(),
                  value: row.email,
                  enabledWhen: { id: 'notify', equals: true },
                },
              ];
              return (
                <MultiPropertyGrid
                  key={selected.map((r) => r.id).join(':')}
                  objects={selected}
                  describe={describe}
                  locale={locale}
                  apply={(row, id, value) =>
                    persisted.element.parse({ ...row, [id]: value })
                  }
                  onCommit={(updated) => {
                    const byId = new Map(updated.map((r) => [r.id, r]));
                    commit(records.map((r) => byId.get(r.id) ?? r));
                  }}
                />
              );
            })()}
          </section>
        )}
        {tab === 'sheet' && (
          <section className="tpl-workspace">
            <WorkbookEditor
              locale={locale}
              persistenceKey="frontend-template.showcase.workbook.v1"
            />
          </section>
        )}
      </div>
    </DirectionProvider>
  );
}
