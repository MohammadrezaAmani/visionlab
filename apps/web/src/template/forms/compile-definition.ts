import { resolveRules } from './rule-model';
import { z } from 'zod';
import {
  decodeDefinition,
  defaultScope,
  validateDefinitionValues,
  type BuilderField,
  type ValidationIssue,
} from './form-definition';
import type { FieldSpec, FormStep, FormValues } from './SchemaForm';
export function compileFormDefinition(
  raw: unknown,
  locale = 'en',
  context: Record<string, unknown> = {},
) {
  const definition = decodeDefinition(raw),
    fields = definition.steps.flatMap((step) => step.fields),
    fa = locale.startsWith('fa');
  const messages: Record<ValidationIssue['code'], string> = {
    required: fa ? 'این فیلد الزامی است.' : 'This field is required.',
    type: fa ? 'نوع مقدار معتبر نیست.' : 'Invalid value type.',
    range: fa
      ? 'مقدار خارج از محدوده مجاز است.'
      : 'Value is outside the allowed range.',
    option: fa ? 'گزینه معتبر انتخاب کنید.' : 'Choose a valid option.',
    format: fa ? 'قالب مقدار معتبر نیست.' : 'Invalid value format.',
  };
  function compile(field: BuilderField, scope: BuilderField[]): FieldSpec {
    const repeating = field.type === 'repeater';
    return {
      name: field.name,
      label: field.label,
      type: field.type,
      expressionVariables: field.expressionVariables,
      expressionContext:
        field.type === 'expression'
          ? (values: FormValues) => resolveRules(scope, values, context).values
          : undefined,
      matrixRows: field.matrixRows,
      matrixColumns: field.matrixColumns,
      threeDimensional: field.threeDimensional,
      description: field.description,
      required: field.required,
      disabled: field.readOnly,
      wide:
        field.wide ??
        (repeating ||
          [
            'recurrence',
            'zoned-datetime',
            'zoned-range',
            'matrix',
            'vector',
            'transfer',
            'textarea',
            'rich-text',
            'code',
            'query',
            'json',
            'formula',
            'expression',
            'structured',
            'location',
            'files',
            'camera',
            'microphone',
            'screen',
          ].includes(field.type)),
      options: field.options,
      placeholder: field.placeholder,
      step: field.step,
      unit: field.unit,
      minDate: field.minDate,
      maxDate: field.maxDate,
      currencies: field.currencies,
      codeLanguage: field.codeLanguage,
      calendar: field.calendar,
      dateConstraints: field.dateConstraints,
      codes: field.codes,
      treeOptions: field.treeOptions,
      multiple: field.multiple,
      mask: field.mask,
      accept: field.accept,
      maxBytes: field.maxBytes,
      maxCount: field.maxCount,
      maxSeconds: field.maxSeconds,
      length: field.length,
      passwordPolicy: field.passwordPolicy,
      showPasswordGenerator: field.showPasswordGenerator,
      showPasswordStrength: field.showPasswordStrength,
      allowOvernight: field.allowOvernight,
      min: repeating ? undefined : field.min,
      max: repeating ? undefined : field.max,
      visible:
        field.visibleWhen || field.rules?.visible
          ? (values: FormValues) =>
              resolveRules(scope, values, context).states[field.name]!.visible
          : undefined,
      resolve: field.rules
        ? (values: FormValues) => {
            const resolved = resolveRules(scope, values, context),
              state = resolved.states[field.name]!;
            return {
              required: state.required,
              disabled: state.disabled,
              min: state.min,
              max: state.max,
              options: field.options?.map((option) => ({
                ...option,
                disabled: state.disabledOptions.includes(option.value),
              })),
              computed: state.computed,
              value: resolved.values[field.name],
              error:
                state.error ?? (state.invalid ? messages.format : undefined),
            };
          }
        : undefined,
      ...(repeating
        ? {
            children: (field.children ?? []).map((child) =>
              compile(child, field.children ?? []),
            ),
            defaultItem: () => defaultScope(field.children ?? []),
            minItems: field.min,
            maxItems: field.max,
          }
        : {}),
    };
  }
  const steps: FormStep[] = definition.steps.map((step) => ({
    id: step.id,
    title: step.title,
    fields: step.fields.map((field) => compile(field, fields)),
  }));
  const schema = z
    .record(z.string(), z.unknown())
    .superRefine((values, ctx) => {
      const result = validateDefinitionValues(definition, values, context);
      for (const issue of result.issues)
        ctx.addIssue({
          code: 'custom',
          path: issue.path,
          message: messages[issue.code],
        });
    })
    .transform(
      (values) => validateDefinitionValues(definition, values, context).data,
    );
  return { definition, schema, steps, defaultValues: defaultScope(fields) };
}
