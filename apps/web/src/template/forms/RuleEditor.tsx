import { useId } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SelectField } from '../ui/SelectField';
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '@/template/shadcn/collapsible';
import { NumericInput } from './controls';
import {
  ruleOperators,
  type FormRules,
  type RuleExpression,
  type RuleOperator,
  type RuleScalar,
} from './rule-model';
import type { BuilderField } from './form-definition';
const literal = (value: RuleScalar = true): RuleExpression => ({
  kind: 'literal',
  value,
});
const condition = (): RuleExpression => ({
  kind: 'binary',
  op: 'eq',
  left: literal(''),
  right: literal(''),
});
const keys = [
  'visible',
  'required',
  'disabled',
  'computed',
  'valid',
  'min',
  'max',
] as const;
type T = (fa: string, en: string) => string;
function Expression({
  value,
  onChange,
  fields,
  t,
  locale,
}: {
  value: RuleExpression;
  onChange: (e: RuleExpression) => void;
  fields: readonly BuilderField[];
  t: T;
  locale: string;
}) {
  const id = useId();
  const kinds = [
    { value: 'literal', label: t('مقدار ثابت', 'Literal') },
    { value: 'field', label: t('فیلد', 'Field') },
    { value: 'context', label: t('متغیر محیط', 'Context variable') },
    { value: 'binary', label: t('عملگر', 'Operator') },
    { value: 'all', label: 'AND' },
    { value: 'any', label: 'OR' },
    { value: 'not', label: 'NOT' },
  ];
  function kind(next: string) {
    switch (next) {
      case 'literal':
        onChange(literal(''));
        break;
      case 'field':
        onChange({ kind: 'field', name: fields[0]?.name ?? '' });
        break;
      case 'context':
        onChange({ kind: 'context', name: '' });
        break;
      case 'binary':
        onChange(condition());
        break;
      case 'all':
      case 'any':
        onChange({ kind: next, items: [condition(), condition()] });
        break;
      case 'not':
        onChange({ kind: 'not', value: literal(true) });
        break;
    }
  }
  const recurse = (
    child: RuleExpression,
    change: (e: RuleExpression) => void,
  ) => (
    <Expression
      value={child}
      onChange={change}
      fields={fields}
      t={t}
      locale={locale}
    />
  );
  const names: Record<RuleOperator, string> = {
    eq: '=',
    ne: '≠',
    gt: '>',
    gte: '≥',
    lt: '<',
    lte: '≤',
    contains: t('شامل', 'Contains'),
    starts: t('شروع با', 'Starts with'),
    ends: t('پایان با', 'Ends with'),
    add: '+',
    sub: '−',
    mul: '×',
    div: '÷',
    mod: '%',
    concat: t('اتصال متن', 'Concatenate'),
  };
  return (
    <div className="ds-rule-expression">
      <SelectField
        id={id}
        label={t('نوع عبارت', 'Expression type')}
        options={kinds}
        value={value.kind}
        onChange={kind}
      />
      {value.kind === 'literal' && (
        <div className="ds-rule-literal">
          <SelectField
            label={t('نوع مقدار', 'Value type')}
            value={value.value === null ? 'null' : typeof value.value}
            options={[
              { value: 'string', label: t('متن', 'Text') },
              { value: 'number', label: t('عدد', 'Number') },
              { value: 'boolean', label: t('منطقی', 'Boolean') },
              { value: 'null', label: 'null' },
            ]}
            onChange={(kind) =>
              onChange(
                literal(
                  kind === 'number'
                    ? 0
                    : kind === 'boolean'
                      ? true
                      : kind === 'null'
                        ? null
                        : '',
                ),
              )
            }
          />
          {typeof value.value === 'number' ? (
            <NumericInput
              aria-label={t('عدد', 'Number')}
              value={value.value}
              onChange={(n) => {
                if (n !== undefined) onChange(literal(n));
              }}
              locale={locale}
            />
          ) : typeof value.value === 'string' ? (
            <Input
              aria-label={t('مقدار', 'Value')}
              value={value.value}
              onChange={(e) => onChange(literal(e.target.value))}
            />
          ) : typeof value.value === 'boolean' ? (
            <SelectField
              label={t('مقدار منطقی', 'Boolean')}
              value={String(value.value)}
              options={[
                { value: 'true', label: t('درست', 'True') },
                { value: 'false', label: t('نادرست', 'False') },
              ]}
              onChange={(v) => onChange(literal(v === 'true'))}
            />
          ) : null}
        </div>
      )}
      {value.kind === 'field' && (
        <SelectField
          label={t('فیلد مرجع', 'Referenced field')}
          value={value.name}
          options={fields.map((f) => ({ value: f.name, label: f.label }))}
          onChange={(name) => onChange({ kind: 'field', name })}
        />
      )}
      {value.kind === 'context' && (
        <Input
          aria-label={t('نام متغیر', 'Context key')}
          dir="ltr"
          value={value.name}
          onChange={(e) => onChange({ kind: 'context', name: e.target.value })}
        />
      )}
      {value.kind === 'binary' && (
        <div className="ds-rule-binary">
          {recurse(value.left, (left) => onChange({ ...value, left }))}
          <SelectField
            label={t('عملگر', 'Operator')}
            value={value.op}
            options={ruleOperators.map((op) => ({
              value: op,
              label: names[op],
            }))}
            onChange={(op) => onChange({ ...value, op: op as RuleOperator })}
          />
          {recurse(value.right, (right) => onChange({ ...value, right }))}
        </div>
      )}
      {value.kind === 'not' &&
        recurse(value.value, (next) => onChange({ kind: 'not', value: next }))}
      {(value.kind === 'all' || value.kind === 'any') && (
        <div className="ds-rule-group">
          {value.items.map((item, i) => (
            <div key={i} className="ds-rule-child">
              {recurse(item, (next) =>
                onChange({
                  ...value,
                  items: value.items.map((x, j) => (i === j ? next : x)),
                }),
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t('حذف شرط', 'Remove condition')}
                disabled={value.items.length === 1}
                onClick={() =>
                  onChange({
                    ...value,
                    items: value.items.filter((_, j) => j !== i),
                  })
                }
              >
                <X size={15} />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              onChange({ ...value, items: [...value.items, condition()] })
            }
          >
            <Plus size={14} />
            {t('افزودن شرط', 'Add condition')}
          </Button>
        </div>
      )}
    </div>
  );
}
export function RuleEditor({
  field,
  fields,
  onChange,
  t,
  locale,
}: {
  field: BuilderField;
  fields: readonly BuilderField[];
  onChange: (rules: FormRules) => void;
  t: T;
  locale: string;
}) {
  const rules = field.rules ?? {},
    [names] = [
      {
        visible: t('نمایش در صورت', 'Visible when'),
        required: t('الزامی در صورت', 'Required when'),
        disabled: t('غیرفعال در صورت', 'Disabled when'),
        computed: t('مقدار محاسباتی', 'Computed value'),
        valid: t('شرط اعتبار', 'Validation condition'),
        min: t('حداقل پویا', 'Dynamic minimum'),
        max: t('حداکثر پویا', 'Dynamic maximum'),
      },
    ];
  return (
    <Collapsible className="ds-rule-editor">
      <CollapsibleTrigger asChild>
        <Button type="button" variant="outline">
          {t('قواعد پیشرفته', 'Advanced rules')} (
          {keys.filter((k) => !!rules[k]).length +
            Object.keys(rules.optionRules ?? {}).length}
          )
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="ds-rule-editor-body">
        {keys.map((key) => (
          <section className="ds-rule-card" key={key}>
            <header>
              <strong>{names[key]}</strong>
              {rules[key] ? (
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t('حذف قاعده', 'Remove rule')}
                  onClick={() => {
                    const next = { ...rules };
                    delete next[key];
                    onChange(next);
                  }}
                >
                  <X size={15} />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    onChange({
                      ...rules,
                      [key]:
                        key === 'computed' || key === 'min' || key === 'max'
                          ? literal(0)
                          : condition(),
                    })
                  }
                >
                  <Plus size={14} />
                  {t('افزودن', 'Add')}
                </Button>
              )}
            </header>
            {rules[key] && (
              <Expression
                value={rules[key]!}
                fields={fields.filter(
                  (f) => key === 'valid' || f.name !== field.name,
                )}
                locale={locale}
                t={t}
                onChange={(expr) => onChange({ ...rules, [key]: expr })}
              />
            )}
          </section>
        ))}
        {field.options?.map((option) => (
          <section key={option.value} className="ds-rule-card">
            <header>
              <strong>
                {t('فعال بودن گزینه', 'Option enabled')}: {option.label}
              </strong>
              {Object.hasOwn(rules.optionRules ?? {}, option.value) ? (
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t('حذف قاعده', 'Remove rule')}
                  onClick={() =>
                    onChange({
                      ...rules,
                      optionRules: Object.fromEntries(
                        Object.entries(rules.optionRules ?? {}).filter(
                          ([key]) => key !== option.value,
                        ),
                      ),
                    })
                  }
                >
                  <X size={15} />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    onChange({
                      ...rules,
                      optionRules: {
                        ...rules.optionRules,
                        [option.value]: condition(),
                      },
                    })
                  }
                >
                  <Plus size={14} />
                  {t('افزودن', 'Add')}
                </Button>
              )}
            </header>
            {rules.optionRules &&
              Object.hasOwn(rules.optionRules, option.value) && (
                <Expression
                  value={rules.optionRules[option.value]!}
                  fields={fields.filter((f) => f.name !== field.name)}
                  locale={locale}
                  t={t}
                  onChange={(expr) =>
                    onChange({
                      ...rules,
                      optionRules: {
                        ...rules.optionRules,
                        [option.value]: expr,
                      },
                    })
                  }
                />
              )}
          </section>
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}
