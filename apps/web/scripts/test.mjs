import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('..', import.meta.url));
const [suite = 'all', ...flags] = process.argv.slice(2);
if (
  !['all', 'template', 'vision'].includes(suite) ||
  flags.some((flag) => flag !== '--unit')
) {
  throw new Error(
    'Usage: node scripts/test.mjs [all|template|vision] [--unit]',
  );
}

function discover(directory) {
  return readdirSync(join(root, directory), { withFileTypes: true }).flatMap(
    (entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return discover(path);
      return entry.isFile() && /\.test\.(?:mts|mjs)$/.test(entry.name)
        ? [path]
        : [];
    },
  );
}

const template = [
  ...discover('src/template'),
  'scripts/repair-template-paths.test.mjs',
];
const vision = [
  ...['src/vision', 'src/app', 'src/i18n', 'src/seo'].flatMap(discover),
  ...discover('scripts').filter((path) => !template.includes(path)),
];
const files = (
  suite === 'template'
    ? template
    : suite === 'vision'
      ? vision
      : [...template, ...vision]
)
  .filter(
    (path) =>
      !flags.includes('--unit') || !path.endsWith('.integration.test.mts'),
  )
  .sort();
if (!files.length) throw new Error(`No tests found for ${suite}`);
console.log(
  `Running ${files.length} ${suite} test files${flags.includes('--unit') ? ' (without HTTP integration tests)' : ''}`,
);
const result = spawnSync(
  process.execPath,
  ['--experimental-strip-types', '--test', ...files],
  {
    cwd: root,
    stdio: 'inherit',
  },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
