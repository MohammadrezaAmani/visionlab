import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ChevronDown,
  Search,
  Check,
  X,
  RotateCcw,
  Undo2,
  Redo2,
} from 'lucide-react';
import type { z } from 'zod';
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '@/template/shadcn/collapsible';
import { Button } from '@/template/ui/Button';
import { Input } from '@/template/ui/Input';
import {
  FieldControl,
  type FieldSpec,
  type FormValues,
} from '../forms/SchemaForm';
import { isJSON, type JSONValue } from '../forms/structured-model';
import type { Option } from '../forms/controls';
import {
  commonProperties,
  propertyState,
  sameValue,
  updateProperties,
  type PropertyDependency,
  PropertyHistory,
} from './property-model';
import './property-grid.css';

type BaseProperty = {
  id: string;
  label: string;
  group: string;
  description?: string;
  readOnly?: boolean;
  mixed?: boolean;
  visibleWhen?: PropertyDependency;
  enabledWhen?: PropertyDependency;
  defaultValue?: unknown;
  validate?: (value: unknown) => string | undefined;
};
export type Property = BaseProperty &
  (
    | { type: 'structured'; value: JSONValue }
    | { type: 'text' | 'color'; value: string }
    | {
        type: 'number';
        value: number;
        min?: number;
        max?: number;
        unit?: string;
      }
    | { type: 'boolean'; value: boolean }
    | { type: 'select'; value: string; options: Option[] }
    /** A schema-backed property uses the same field renderer as SchemaForm. The caller must supply authoritative validation. */
    | {
        type: 'field';
        value: unknown;
        field: Omit<FieldSpec, 'name' | 'label'>;
        schema: z.ZodType;
        context?: FormValues;
      }
  );
function fieldSpec(property: Property): FieldSpec {
  const base = { name: property.id, label: property.label };
  switch (property.type) {
    case 'field':
      return { ...property.field, ...base };
    case 'number':
      return {
        ...base,
        type: 'number',
        min: property.min,
        max: property.max,
        unit: property.unit,
      };
    case 'select':
      return { ...base, type: 'select', options: property.options };
    case 'boolean':
      return { ...base, type: 'checkbox' };
    default:
      return { ...base, type: property.type };
  }
}
function validate(
  property: Property,
  value: unknown,
  properties: readonly Property[] = [],
): void {
  const message = property.validate?.(value);
  if (message) throw new Error(message);
  switch (property.type) {
    case 'field': {
      const context = {
          ...Object.fromEntries(properties.map((p) => [p.id, p.value])),
          ...property.context,
          [property.id]: value,
        },
        spec = property.field,
        resolved = spec.resolve?.(context);
      if (
        (spec.visible && !spec.visible(context)) ||
        (typeof spec.disabled === 'function' && spec.disabled(context)) ||
        spec.disabled === true ||
        resolved?.disabled ||
        resolved?.computed ||
        resolved?.error
      )
        throw new Error(resolved?.error ?? 'Property is unavailable');
      const options =
        resolved?.options ??
        (typeof spec.options === 'function'
          ? spec.options(context)
          : spec.options);
      if (
        (spec.type === 'select' &&
          options &&
          !options.some((o) => o.value === value && !o.disabled)) ||
        (spec.type === 'multi-select' &&
          options &&
          (!Array.isArray(value) ||
            value.some(
              (item) => !options.some((o) => o.value === item && !o.disabled),
            )))
      )
        throw new Error('Invalid property option');
      const result = property.schema.safeParse(value);
      if (!result.success)
        throw new Error(
          result.error.issues.map((issue) => issue.message).join('; '),
        );
      break;
    }
    case 'structured':
      if (!isJSON(value)) throw new Error('Invalid property structure');
      break;
    case 'number':
      if (
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        (property.min !== undefined && value < property.min) ||
        (property.max !== undefined && value > property.max)
      )
        throw new Error('Invalid number');
      break;
    case 'select':
      if (!property.options.some((o) => o.value === value && !o.disabled))
        throw new Error('Invalid option');
      break;
    case 'boolean':
      if (typeof value !== 'boolean') throw new Error('Invalid boolean');
      break;
    case 'color':
    case 'text':
      if (typeof value !== 'string') throw new Error('Invalid text');
      break;
  }
}
function PropertyRow({
  property,
  onCommit,
  locale,
  locked,
  values,
}: {
  property: Property;
  onCommit: (id: string, value: unknown) => Promise<void>;
  locale: string;
  locked: boolean;
  values: FormValues;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const id = useId(),
    [draft, setDraft] = useState<unknown>(property.value),
    [error, setError] = useState(''),
    [editingMixed, setEditingMixed] = useState(false);
  const original = useRef({
    value: property.value,
    mixed: property.mixed,
    id: property.id,
  });
  const dirty = property.mixed
    ? editingMixed
    : !sameValue(draft, property.value);
  useEffect(() => {
    const previous = original.current;
    if (
      previous.id !== property.id ||
      previous.mixed !== property.mixed ||
      !sameValue(previous.value, property.value)
    ) {
      original.current = {
        id: property.id,
        value: property.value,
        mixed: property.mixed,
      };
      setDraft(property.value);
      setError('');
      setEditingMixed(false);
    }
  }, [property.id, property.value, property.mixed]);
  const disabled = locked || !!property.readOnly;
  const spec = fieldSpec(property),
    context =
      property.type === 'field'
        ? { ...values, ...property.context, [property.id]: draft }
        : { ...values, [property.id]: draft };
  const resolved = spec.resolve?.(context),
    blocked =
      disabled ||
      !!resolved?.disabled ||
      !!resolved?.computed ||
      (typeof spec.disabled === 'function'
        ? spec.disabled(context)
        : !!spec.disabled);
  async function save(value: unknown) {
    if (blocked) return;
    setError('');
    try {
      if (resolved?.error) throw new Error(resolved.error);
      await onCommit(property.id, value);
      setEditingMixed(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  const hasDefault = Object.hasOwn(property, 'defaultValue');
  return (
    <div className="tpl-property-row ds-property-row">
      <div>
        <label htmlFor={id}>{property.label}</label>
        {property.description && (
          <small id={`${id}-hint`}>{property.description}</small>
        )}
        {hasDefault && !sameValue(property.defaultValue, property.value) && (
          <span
            className="ds-property-changed"
            title={t('تغییر یافته از پیش‌فرض', 'Changed from default')}
          />
        )}
      </div>
      <div className="ds-property-control">
        {property.mixed && !editingMixed ? (
          <div className="tpl-row">
            <span className="mixed-property">
              {t('مقادیر متفاوت', 'Mixed values')}
            </span>
            <Button
              size="sm"
              type="button"
              variant="outline"
              disabled={blocked}
              onClick={() => setEditingMixed(true)}
            >
              {t('تنظیم برای همه', 'Set for all')}
            </Button>
          </div>
        ) : (
          <FieldControl
            spec={spec}
            value={draft}
            change={setDraft}
            id={id}
            disabled={disabled}
            locale={locale}
            values={context}
            invalid={!!error}
          />
        )}{' '}
        {error && (
          <small id={`${id}-error`} role="alert" className="tpl-error">
            {error}
          </small>
        )}
      </div>
      <div className="ds-property-actions">
        {hasDefault &&
          (property.mixed ||
            !sameValue(property.value, property.defaultValue)) && (
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={blocked}
              title={t('مقدار پیش‌فرض', 'Restore default')}
              aria-label={t('مقدار پیش‌فرض', 'Restore default')}
              onClick={() => void save(property.defaultValue)}
            >
              <RotateCcw size={15} />
            </Button>
          )}
        {dirty && !blocked && (
          <>
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              onClick={() => void save(draft)}
              aria-label={t('ذخیره', 'Save')}
              title={t('ذخیره', 'Save')}
            >
              <Check size={16} />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              onClick={() => {
                setDraft(property.value);
                setError('');
                setEditingMixed(false);
              }}
              aria-label={t('بازگردانی', 'Revert')}
            >
              <X size={16} />
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
export function PropertyGrid({
  properties,
  onCommit,
  locale = 'en',
  locked = false,
  toolbar,
}: {
  properties: Property[];
  onCommit: (id: string, value: unknown) => void | Promise<void>;
  locale?: string;
  locked?: boolean;
  toolbar?: ReactNode;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const [search, setSearch] = useState(''),
    [busy, setBusy] = useState(false),
    pending = useRef(false);
  const values = Object.fromEntries(properties.map((p) => [p.id, p.value]));
  const groups = useMemo(() => {
    const groups = new Map<string, Property[]>();
    for (const p of properties) {
      const state = propertyState(properties, p.id);
      if (!state.visible) continue;
      if (
        !`${p.label} ${p.group} ${p.description ?? ''}`
          .toLocaleLowerCase(locale)
          .includes(search.trim().toLocaleLowerCase(locale))
      )
        continue;
      const group = groups.get(p.group) ?? [];
      group.push(state.enabled ? p : { ...p, readOnly: true });
      groups.set(p.group, group);
    }
    return [...groups];
  }, [properties, search, locale]);
  async function commit(id: string, value: unknown) {
    if (locked || pending.current)
      throw new Error(
        t('عملیات دیگری در حال اجراست', 'Another operation is in progress'),
      );
    const p = properties.find((property) => property.id === id);
    if (!p || !propertyState(properties, id).enabled)
      throw new Error(t('خصوصیت قابل ویرایش نیست', 'Property is unavailable'));
    validate(p, value, properties);
    pending.current = true;
    setBusy(true);
    try {
      await onCommit(id, value);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <section
      className="tpl-table ds-property-grid"
      dir={/^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr'}
    >
      <div className="ds-property-toolbar">
        <div className="tpl-search">
          <Search size={16} />
          <Input
            aria-label={t('جستجوی خصوصیات', 'Search properties')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {toolbar}
      </div>
      {groups.length ? (
        groups.map(([group, items]) => (
          <Collapsible key={group} defaultOpen className="tpl-property-group">
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className="tpl-property-heading"
              >
                <span>{group}</span>
                <ChevronDown size={16} />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              {items.map((property) => (
                <PropertyRow
                  key={property.id}
                  property={property}
                  locale={locale}
                  onCommit={commit}
                  locked={locked || busy}
                  values={values}
                />
              ))}
            </CollapsibleContent>
          </Collapsible>
        ))
      ) : (
        <div className="tpl-empty">
          {t('خصوصیتی یافت نشد', 'No properties')}
        </div>
      )}
    </section>
  );
}

export function MultiPropertyGrid<T>({
  objects,
  describe,
  apply,
  onCommit,
  locale = 'en',
}: {
  objects: readonly T[];
  describe: (object: T) => Property[];
  apply: (object: T, id: string, value: unknown) => T;
  onCommit: (objects: T[]) => void | Promise<void>;
  locale?: string;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const history = useRef(new PropertyHistory<T>()),
    pending = useRef(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const entries = commonProperties(objects.map(describe));
  const properties: Property[] = entries.map(
    ({ property, instances, mixed, readOnly }): Property => {
      const base = {
        ...property,
        mixed,
        readOnly,
        visibleWhen: undefined,
        enabledWhen: undefined,
      };
      // Do not present a misleading shared default if selected objects have different defaults.
      if (
        !instances.every(
          (p) =>
            Object.hasOwn(p, 'defaultValue') &&
            sameValue(p.defaultValue, property.defaultValue),
        )
      )
        delete base.defaultValue;
      if (property.type === 'select') {
        const options = property.options.filter((option) =>
          instances.every(
            (p) =>
              p.type === 'select' &&
              p.options.some((o) => o.value === option.value && !o.disabled),
          ),
        );
        const selected: Property = {
          ...property,
          mixed,
          visibleWhen: undefined,
          enabledWhen: undefined,
          options,
          readOnly: readOnly || !options.length,
        };
        if (!Object.hasOwn(base, 'defaultValue')) delete selected.defaultValue;
        return selected;
      }
      if (
        property.type === 'field' &&
        !instances.every(
          (p) => p.type === 'field' && p.field.type === property.field.type,
        )
      )
        return { ...base, readOnly: true };
      return base;
    },
  );
  async function transaction(run: () => Promise<void>) {
    if (pending.current)
      throw new Error(
        t('عملیات دیگری در حال اجراست', 'Another operation is in progress'),
      );
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await run();
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function restore(direction: 'undo' | 'redo') {
    try {
      await transaction(async () => {
        const change = history.current.prepare(direction, objects);
        await onCommit(change.values);
        change.finish();
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <>
      <PropertyGrid
        locale={locale}
        properties={properties}
        locked={busy}
        toolbar={
          <>
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={busy || !history.current.can('undo', objects)}
              aria-label={t('واگرد', 'Undo')}
              onClick={() => void restore('undo')}
            >
              <Undo2 size={16} />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={busy || !history.current.can('redo', objects)}
              aria-label={t('از نو', 'Redo')}
              onClick={() => void restore('redo')}
            >
              <Redo2 size={16} />
            </Button>
          </>
        }
        onCommit={async (id, value) =>
          transaction(async () => {
            const next = updateProperties(
              objects,
              describe,
              id,
              value,
              apply,
              validate,
            );
            const before = structuredClone([...objects]),
              after = structuredClone(next);
            await onCommit(next);
            history.current.record(before, after);
          })
        }
      />
      {error && (
        <p role="alert" className="tpl-error">
          {error}
        </p>
      )}
    </>
  );
}
