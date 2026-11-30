import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { validTemporalValue } from './forms/temporal-model.ts';
const ts = createRequire(import.meta.url)(
  'typescript',
) as typeof import('typescript');
const root = fileURLToPath(new URL('.', import.meta.url));
function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() && e.name !== 'shadcn'
      ? [...files(join(dir, e.name))]
      : e.isFile() && e.name.endsWith('.tsx')
        ? [join(dir, e.name)]
        : [],
  );
}
test('application does not render raw visible native controls', () => {
  const violations: string[] = [];
  for (const file of files(join(root, '..'))) {
    const source = ts.createSourceFile(
      file,
      readFileSync(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const visit = (node: import('typescript').Node) => {
      if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
        const tag = node.tagName.getText(source);
        const attr = (name: string) =>
          node.attributes.properties.find(
            (p): p is import('typescript').JsxAttribute =>
              ts.isJsxAttribute(p) && p.name.getText(source) === name,
          );
        const literal = attr('type')?.initializer;
        const type =
          literal && ts.isStringLiteral(literal) ? literal.text : undefined;
        if (
          tag === 'select' ||
          tag === 'textarea' ||
          tag === 'details' ||
          (tag === 'input' &&
            !((type === 'file' || type === 'hidden') && attr('hidden'))) ||
          (tag === 'Input' &&
            type &&
            [
              'date',
              'time',
              'datetime-local',
              'month',
              'week',
              'color',
              'range',
              'checkbox',
              'radio',
              'file',
              'number',
            ].includes(type))
        )
          violations.push(
            `${file}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${tag}/${type ?? ''}`,
          );
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.deepEqual(violations, []);
});
test('custom temporal controls reject incomplete and impossible values', () => {
  assert.equal(validTemporalValue('time', '23:59'), true);
  assert.equal(validTemporalValue('time', '24:00'), false);
  assert.equal(validTemporalValue('time', '12:'), false);
  assert.equal(validTemporalValue('month', '2024-02'), true);
  assert.equal(validTemporalValue('month', '2024-13'), false);
  assert.equal(validTemporalValue('month', '-01'), false);
  assert.equal(validTemporalValue('datetime-local', '2024-02-29T12:30'), true);
  assert.equal(validTemporalValue('datetime-local', '2023-02-29T12:30'), false);
  assert.equal(validTemporalValue('datetime-local', 'T12:30'), false);
  assert.equal(validTemporalValue('datetime-local', ''), true);
});

// The registry is generated externally. Use the shared wrapper for sizing and
// keep the direction prop on Radix DropdownMenu.Root, not its Content type.
test('template buttons use the shared geometry contract and menu content has no dir prop', () => {
  const violations: string[] = [];
  for (const file of files(root)) {
    const source = ts.createSourceFile(
      file,
      readFileSync(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const visit = (node: import('typescript').Node) => {
      if (
        ts.isImportDeclaration(node) &&
        ts.isStringLiteral(node.moduleSpecifier) &&
        node.moduleSpecifier.text === '@/template/shadcn/button' &&
        file !== join(root, 'ui', 'Button.tsx')
      )
        violations.push(`${file}: import shared ui/Button instead`);
      if (
        (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
        node.tagName.getText(source) === 'DropdownMenuContent' &&
        node.attributes.properties.some(
          (p) => ts.isJsxAttribute(p) && p.name.getText(source) === 'dir',
        )
      )
        violations.push(`${file}: direction belongs to DropdownMenu root`);
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.deepEqual(violations, []);
});

test('all application consumers use the unified UI, and native confirmations are forbidden', () => {
  const violations: string[] = [];
  for (const file of files(join(root, '..'))) {
    const code = readFileSync(file, 'utf8');
    if (
      /(?:@\/components\/ui\/|window\.(?:confirm|prompt|alert)\s*\()/.test(code)
    )
      violations.push(file);
  }
  assert.deepEqual(violations, []);
});

test('native prompt and alert are not used, and direct confirmations require the shared provider', () => {
  const violations: string[] = [];
  for (const file of files(join(root, '..'))) {
    const source = ts.createSourceFile(
      file,
      readFileSync(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const code = source.getFullText();
    const visit = (node: import('typescript').Node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const name = node.expression.text;
        if (
          name === 'prompt' ||
          name === 'alert' ||
          (name === 'confirm' && !/\buseConfirm\b/.test(code))
        )
          violations.push(`${file}: ${name}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.deepEqual(violations, []);
});
