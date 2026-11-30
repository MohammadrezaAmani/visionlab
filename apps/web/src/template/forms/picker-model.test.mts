import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeLocale,
  localeOptions,
  fontFamilyCSS,
  fontOptions,
  suggestionOptions,
} from './picker-model.ts';
import {
  decodeDefinition,
  validateDefinitionValues,
} from './form-definition.ts';
test('locale choices use canonical BCP47 codes and deduplicate aliases', () => {
  assert.equal(normalizeLocale('FA-ir'), 'fa-IR');
  assert.equal(normalizeLocale('not_a_locale'), undefined);
  assert.deepEqual(
    localeOptions(['fa-ir', 'FA-IR', 'en-US', 'bad_'], 'en')
      .map((o) => o.value)
      .sort(),
    ['en-US', 'fa-IR'],
  );
});
test('font families are deduplicated and escaped as CSS data', () => {
  assert.equal(fontFamilyCSS('system-ui'), 'system-ui');
  assert.equal(fontFamilyCSS('A"B\\C'), '"A\\22 B\\5c C"');
  assert.deepEqual(
    fontOptions(['Inter', ' Inter ', '', '\u0000bad'], 'en').map(
      (o) => o.value,
    ),
    ['Inter'],
  );
});
test('autocomplete ranks exact suggestions and respects arbitrary literal values', () => {
  const options = [
    { value: 'ny', label: 'New York' },
    { value: 'york', label: 'York' },
    { value: 'york2', label: 'York', disabled: true },
  ];
  assert.deepEqual(
    suggestionOptions(options, 'york', 'en').map((o) => o.value),
    ['york', 'york2', 'ny'],
  );
  assert.deepEqual(suggestionOptions(options, '[', 'en'), []);
});
test('builder supports picker values without requiring free text to be a listed option', () => {
  const definition = decodeDefinition({
    version: 1,
    title: 'Pickers',
    steps: [
      {
        id: 'step',
        title: 'Pickers',
        fields: [
          {
            id: 'l',
            name: 'locale',
            label: 'Locale',
            type: 'locale-code',
            codes: ['fa-ir', 'en-us'],
          },
          {
            id: 'i',
            name: 'icon',
            label: 'Icon',
            type: 'icon',
            codes: ['home'],
          },
          {
            id: 'a',
            name: 'search',
            label: 'Search',
            type: 'autocomplete',
            options: [{ value: 'a', label: 'A' }],
          },
        ],
      },
    ],
  });
  const value = { locale: 'fa-IR', icon: 'home', search: 'other' };
  assert.deepEqual(validateDefinitionValues(definition, value), {
    issues: [],
    data: value,
  });
  assert.equal(
    validateDefinitionValues(definition, {
      ...value,
      locale: 'tr-TR',
      icon: 'unknown',
    }).issues.length,
    2,
  );
});
