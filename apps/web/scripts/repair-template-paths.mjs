import {
  constants,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmdirSync,
  unlinkSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Recover files from the literal alias directory created by older setup runs.
// Never overwrite a different component or remove unrelated files.
export function repairTemplatePaths(appRoot, workspaceRoot) {
  const target = join(appRoot, 'src', 'template', 'shadcn');
  const sources = [...new Set([appRoot, workspaceRoot])].map((root) =>
    join(root, '@', 'template', 'shadcn'),
  );
  const files = new Map();
  const directories = [];
  const existingSources = sources.filter(existsSync);
  function scan(source, relative = '') {
    const directory = join(source, relative);
    if (!lstatSync(directory).isDirectory())
      throw new Error(`Not a regular directory: ${directory}`);
    directories.push(directory);
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(relative, entry.name);
      const from = join(source, path);
      if (entry.isDirectory()) scan(source, path);
      else if (entry.isFile()) {
        const to = join(target, path);
        const group = files.get(to) ?? [];
        group.push(from);
        files.set(to, group);
      } else throw new Error(`Refusing to migrate non-regular file: ${from}`);
    }
  }
  for (const source of existingSources) scan(source);
  // Preflight every file before writing anything, including duplicate sources.
  for (const [to, from] of files) {
    const original = readFileSync(from[0]);
    const candidates = [...from.slice(1), ...(existsSync(to) ? [to] : [])];
    for (const candidate of candidates) {
      if (
        !lstatSync(candidate).isFile() ||
        !original.equals(readFileSync(candidate))
      ) {
        throw new Error(
          `Conflicting generated components: ${from[0]} and ${candidate}. Resolve manually; no files overwritten.`,
        );
      }
    }
  }
  for (const [to, from] of files) {
    if (!existsSync(to)) {
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(from[0], to, constants.COPYFILE_EXCL);
    }
  }
  // Check contents again before deleting the misplaced copies.
  for (const [to, from] of files) {
    for (const path of from) {
      if (!readFileSync(to).equals(readFileSync(path)))
        throw new Error(`Copy verification failed: ${path}`);
    }
  }
  for (const from of files.values()) for (const path of from) unlinkSync(path);
  for (const path of directories.reverse()) rmdirSync(path);
  for (const source of existingSources) {
    for (const parent of [dirname(source), dirname(dirname(source))]) {
      if (existsSync(parent) && readdirSync(parent).length === 0)
        rmdirSync(parent);
    }
  }
  return files.size;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const appRoot = fileURLToPath(new URL('..', import.meta.url));
  const workspaceRoot = fileURLToPath(new URL('../../..', import.meta.url));
  console.log(
    `Recovered ${repairTemplatePaths(appRoot, workspaceRoot)} misplaced shadcn files.`,
  );
}
