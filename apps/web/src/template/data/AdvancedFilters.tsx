import { Plus, Trash2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SelectField } from '../ui/SelectField';
import { CalendarPicker } from '../forms/CalendarPicker';
import {
  operatorsFor,
  needsValue,
  type FilterNode,
  type FilterGroup,
  type FilterCondition,
  type AdvancedField,
  type Operator,
} from './advanced-filter';
export const createGroup = (): FilterGroup => ({
  id: crypto.randomUUID(),
  type: 'group',
  join: 'and',
  children: [],
});
const createCondition = (field: AdvancedField): FilterCondition => ({
  id: crypto.randomUUID(),
  type: 'condition',
  field: field.id,
  operator: operatorsFor(field.kind)[0]!,
  value: field.kind === 'boolean' ? 'true' : '',
});
const replaceChild = (
  group: FilterGroup,
  id: string,
  node?: FilterNode,
): FilterGroup => ({
  ...group,
  children: group.children.flatMap((child) =>
    child.id !== id ? [child] : node ? [node] : [],
  ),
});
type Translate = (fa: string, en: string) => string;
function labels(t: Translate): Record<Operator, string> {
  return {
    empty: t('خالی است', 'Is empty'),
    'not-empty': t('خالی نیست', 'Is not empty'),
    contains: t('شامل', 'Contains'),
    starts: t('شروع با', 'Starts with'),
    ends: t('پایان با', 'Ends with'),
    eq: t('برابر', 'Equals'),
    ne: t('نابرابر', 'Not equal'),
    gt: t('بزرگ‌تر از / بعد از', 'Greater than / after'),
    gte: t('بزرگ‌تر یا مساوی', 'At least / on or after'),
    lt: t('کوچک‌تر از / قبل از', 'Less than / before'),
    lte: t('کوچک‌تر یا مساوی', 'At most / on or before'),
    'last-days': t('در چند روز اخیر', 'In the last N days'),
  };
}
function ConditionEditor({
  node,
  fields,
  onChange,
  onRemove,
  locale,
  dir,
  t,
}: {
  node: FilterCondition;
  fields: AdvancedField[];
  onChange: (value: FilterCondition) => void;
  onRemove: () => void;
  locale: string;
  dir: 'rtl' | 'ltr';
  t: Translate;
}) {
  const field = fields.find((f) => f.id === node.field);
  const opLabels = labels(t);
  return (
    <div className="tpl-advanced-condition">
      <SelectField
        label={t('ستون', 'Column')}
        dir={dir}
        value={node.field}
        options={fields.map((f) => ({ value: f.id, label: f.label }))}
        onChange={(id) => {
          const next = fields.find((f) => f.id === id);
          if (next) onChange({ ...createCondition(next), id: node.id });
        }}
      />
      {field && (
        <SelectField
          label={t('عملگر', 'Operator')}
          dir={dir}
          value={node.operator}
          options={operatorsFor(field.kind).map((op) => ({
            value: op,
            label: opLabels[op],
          }))}
          onChange={(op) =>
            onChange({
              ...node,
              operator: op as Operator,
              value: field.kind === 'boolean' ? 'true' : '',
            })
          }
        />
      )}
      {field && needsValue(node.operator) && (
        <div className="tpl-advanced-value">
          {field.kind === 'boolean' || field.kind === 'set' ? (
            <SelectField
              label={t('مقدار', 'Value')}
              dir={dir}
              value={node.value}
              options={
                field.kind === 'boolean'
                  ? [
                      { value: 'true', label: t('بله', 'True') },
                      { value: 'false', label: t('خیر', 'False') },
                    ]
                  : (field.options ?? [])
              }
              onChange={(value) => onChange({ ...node, value })}
            />
          ) : field.kind === 'date' && node.operator !== 'last-days' ? (
            <CalendarPicker
              value={node.value ? [node.value] : []}
              onChange={(v) => onChange({ ...node, value: v[0] ?? '' })}
              locale={locale}
              dir={dir}
            />
          ) : (
            <Input
              aria-label={
                node.operator === 'last-days'
                  ? t('تعداد روز', 'Number of days')
                  : t('مقدار', 'Value')
              }
              placeholder={
                node.operator === 'last-days'
                  ? t('تعداد روز', 'Days')
                  : t('مقدار', 'Value')
              }
              inputMode={
                field.kind === 'number' || node.operator === 'last-days'
                  ? 'decimal'
                  : 'text'
              }
              dir={
                field.kind === 'number' || node.operator === 'last-days'
                  ? 'ltr'
                  : dir
              }
              value={node.value}
              onChange={(e) => onChange({ ...node, value: e.target.value })}
            />
          )}
        </div>
      )}
      <Button
        type="button"
        size="icon"
        variant="ghost"
        aria-label={t('حذف شرط', 'Remove condition')}
        onClick={onRemove}
      >
        <Trash2 size={16} />
      </Button>
    </div>
  );
}
export function GroupEditor({
  node,
  fields,
  onChange,
  onRemove,
  locale,
  dir,
  t,
}: {
  node: FilterGroup;
  fields: AdvancedField[];
  onChange: (value: FilterGroup) => void;
  onRemove?: () => void;
  locale: string;
  dir: 'rtl' | 'ltr';
  t: Translate;
}) {
  return (
    <section className="tpl-advanced-group">
      <header>
        <SelectField
          label={t('ترکیب شروط', 'Match conditions')}
          value={node.join}
          dir={dir}
          options={[
            {
              value: 'and',
              label: t('همه شروط (AND)', 'All conditions (AND)'),
            },
            {
              value: 'or',
              label: t('حداقل یک شرط (OR)', 'Any condition (OR)'),
            },
          ]}
          onChange={(join) =>
            onChange({ ...node, join: join === 'or' ? 'or' : 'and' })
          }
        />
        {onRemove && (
          <Button
            size="icon"
            type="button"
            variant="ghost"
            aria-label={t('حذف گروه', 'Remove group')}
            onClick={onRemove}
          >
            <Trash2 size={16} />
          </Button>
        )}
      </header>
      {node.children.map((child) =>
        child.type === 'group' ? (
          <GroupEditor
            key={child.id}
            node={child}
            fields={fields}
            locale={locale}
            dir={dir}
            t={t}
            onChange={(next) => onChange(replaceChild(node, child.id, next))}
            onRemove={() => onChange(replaceChild(node, child.id))}
          />
        ) : (
          <ConditionEditor
            key={child.id}
            node={child}
            fields={fields}
            locale={locale}
            dir={dir}
            t={t}
            onChange={(next) => onChange(replaceChild(node, child.id, next))}
            onRemove={() => onChange(replaceChild(node, child.id))}
          />
        ),
      )}
      <footer>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!fields.length}
          onClick={() =>
            onChange({
              ...node,
              children: [...node.children, createCondition(fields[0]!)],
            })
          }
        >
          <Plus size={15} />
          {t('شرط', 'Condition')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!fields.length}
          onClick={() =>
            onChange({
              ...node,
              children: [
                ...node.children,
                { ...createGroup(), children: [createCondition(fields[0]!)] },
              ],
            })
          }
        >
          <Plus size={15} />
          {t('گروه شروط', 'Condition group')}
        </Button>
      </footer>
    </section>
  );
}
