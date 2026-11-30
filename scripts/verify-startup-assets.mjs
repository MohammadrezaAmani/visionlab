import { readFileSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

// Vite's actual manifest contains the static imports of each emitted chunk.
// Dynamic imports are deliberately excluded, except ObjectTool which is rendered
// on initial navigation to either tool. Never count all of dist as startup JS.
export function startupGraph(manifest, component = 'ObjectTool') {
  const shell = Object.keys(manifest).find(
    (key) =>
      manifest[key].isEntry &&
      (key === 'index.html' ||
        manifest[key].src === 'index.html' ||
        key === 'src/main.tsx'),
  );
  const entry = `src/vision/${component}.tsx`;
  const tool = Object.keys(manifest).find(
    (key) =>
      key === entry ||
      manifest[key].src === entry ||
      (!manifest[key].src &&
        manifest[key].isDynamicEntry &&
        manifest[key].name === component),
  );
  if (!shell || !tool)
    throw new Error(`Missing shell or ${component} in Vite manifest`);
  const seen = new Set(),
    files = new Set();
  const walk = (key) => {
    if (seen.has(key)) return;
    const chunk = manifest[key];
    if (!chunk) throw new Error(`Missing static dependency: ${key}`);
    seen.add(key);
    for (const file of [
      chunk.file,
      ...(chunk.css ?? []),
      ...(chunk.assets ?? []),
    ]) {
      if (
        typeof file !== 'string' ||
        !file ||
        file.includes('\\') ||
        isAbsolute(file) ||
        file.split('/').includes('..')
      )
        throw new Error(`Invalid manifest path: ${file}`);
      if (
        /(?:^|\/)(?:vision-assets|archive)\/|\.(?:onnx|tflite|wasm)$/i.test(
          file,
        )
      )
        throw new Error(`Heavy or archived asset in initial graph: ${file}`);
      files.add(file);
    }
    if (
      /(?:^|\/)(?:ResultsTable|HistoryTable|ArchiveHistory|SettingsPage)\.tsx$/.test(
        chunk.src ?? key,
      )
    )
      throw new Error(`Deferred component in startup graph: ${key}`);
    for (const dep of chunk.imports ?? []) walk(dep);
  };
  walk(shell);
  walk(tool);
  return { files: [...files].sort(), toolFile: manifest[tool].file };
}
export function verifyStartup(dist, base) {
  const manifest = JSON.parse(
    readFileSync(resolve(dist, '.vite/manifest.json'), 'utf8'),
  );
  const { files, toolFile } = startupGraph(manifest);
  const photo = startupGraph(manifest, 'PhotoOrganizer');
  for (const [route, entryFile] of [
    ['object-detection', toolFile],
    ['object-counter', toolFile],
    ['photo-organizer', photo.toolFile],
  ]) {
    const html = readFileSync(resolve(dist, route, 'index.html'), 'utf8');
    if (
      ![...html.matchAll(/<link\b[^>]*>/g)].some(
        ([tag]) =>
          tag.includes('rel="modulepreload"') &&
          tag.includes(`href="${base}${entryFile}"`),
      )
    )
      throw new Error(`Missing tool preload: ${route}`);
    if (!html.includes('vision-static'))
      throw new Error(`Missing initial HTML: ${route}`);
    if (
      /(?:src|href)="[^"\n]*(?:vision-assets\/|\.onnx"|\.tflite"|\.wasm")/i.test(
        html,
      )
    )
      throw new Error(`Initial HTML references a model: ${route}`);
  }
  let raw = 0,
    gzip = 0;
  for (const file of files) {
    const path = resolve(dist, file);
    if (relative(dist, path).startsWith('..'))
      throw new Error(`Asset escaped dist: ${file}`);
    const bytes = readFileSync(path);
    raw += bytes.length;
    gzip += gzipSync(bytes).length;
  }
  return { files: files.length, rawBytes: raw, gzipBytes: gzip };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const base = process.env.VITE_BASE_PATH || '/';
  const result = verifyStartup(resolve('apps/web/dist'), base);
  console.log(
    `Startup graph: ${result.files} files, ${(result.rawBytes / 1024).toFixed(1)} KiB raw, ${(result.gzipBytes / 1024).toFixed(1)} KiB gzip estimate (excludes HTML, PWA background downloads and lazy features)`,
  );
}
