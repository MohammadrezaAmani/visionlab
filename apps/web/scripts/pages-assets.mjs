import {
  readFile,
  writeFile,
  stat,
  readdir,
  mkdir,
  rm,
  cp,
} from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { assetPlan } from './vision-asset-plan.mjs';
import { inspectAsset, installAssets } from './vision-assets.mjs';
const web = fileURLToPath(new URL('../', import.meta.url));
const source = join(web, 'public', 'vision-assets'),
  dist = join(web, 'dist');
export const PAGES_LIMIT = 1_000_000_000;
export const OCR_WORKER = 'photos/ocr/worker.min.js';
export function pagesFlags(env = process.env) {
  const profile = env.VISIONLAB_MODEL_PROFILE || 'standard';
  if (!['standard', 'all'].includes(profile))
    throw Error('VISIONLAB_MODEL_PROFILE must be standard or all');
  if (profile === 'all')
    return ['--all', '--photos', '--photo-intelligence', '--photo-ram'];
  return [
    '--standard',
    '--photo-tags',
    ...(env.VISIONLAB_ENABLE_FACE_MODELS === 'false' ? [] : ['--photos']),
    ...(env.VISIONLAB_ENABLE_PHOTO_OCR === 'false' ? [] : ['--photo-ocr']),
    ...(env.VISIONLAB_ENABLE_PHOTO_DEEP === 'true'
      ? ['--photo-intelligence']
      : []),
    ...(env.VISIONLAB_ENABLE_PHOTO_RAM === 'true' ? ['--photo-ram'] : []),
  ];
}
export async function verifiedInventory(directory, plan) {
  const manifest = JSON.parse(
      await readFile(join(directory, 'manifest.json'), 'utf8'),
    ),
    inventory = {};
  for (const [name, url] of plan) {
    const e = manifest[name];
    if (!e || e.url !== url) throw Error(`Missing required asset: ${name}`);
    const actual = await inspectAsset(join(directory, name), name);
    if (e.bytes !== actual.bytes || e.sha256 !== actual.sha256)
      throw Error(`Asset integrity mismatch: ${name}`);
    inventory[name] = { url, ...actual };
  }
  return inventory;
}
export function inventoryBytes(inventory) {
  return Object.values(inventory).reduce((sum, e) => sum + e.bytes, 0);
}
export function assetMime(name) {
  return name.endsWith('.wasm')
    ? 'application/wasm'
    : /\.m?js$/.test(name)
      ? 'application/javascript'
      : name.endsWith('.json')
        ? 'application/json'
        : name.endsWith('.txt') || name.endsWith('/LICENSE')
          ? 'text/plain'
          : 'application/octet-stream';
}
export function publicRoot(value) {
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error('Model host must be a public HTTPS URL');
  return url.href.replace(/\/+$/, '') + '/';
}
export function mirrorConfig(env) {
  const keys = [
    'VISIONLAB_MODEL_PUBLIC_URL',
    'VISIONLAB_MODEL_BUCKET',
    'VISIONLAB_MODEL_S3_ENDPOINT',
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
  ];
  if (!keys.some((k) => env[k])) return null;
  for (const key of keys)
    if (!env[key]) throw Error(`Missing ${key} for external model hosting`);
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(env.VISIONLAB_MODEL_BUCKET))
    throw Error('Invalid model bucket name');
  const root = publicRoot(env.VISIONLAB_MODEL_PUBLIC_URL),
    keyPrefix = new URL(root).pathname.slice(1);
  if (!/^[a-zA-Z0-9/_-]*$/.test(keyPrefix))
    throw Error('Model public URL path must be a simple bucket prefix');
  return {
    root,
    keyPrefix,
    bucket: env.VISIONLAB_MODEL_BUCKET,
    endpoint: publicRoot(env.VISIONLAB_MODEL_S3_ENDPOINT),
  };
}
function awsCommand(args, config, stdio = 'inherit') {
  return spawnSync(
    'aws',
    [...args, '--endpoint-url', config.endpoint, '--no-cli-pager'],
    {
      stdio,
      encoding: 'utf8',
      env: {
        ...process.env,
        AWS_DEFAULT_REGION: process.env.AWS_DEFAULT_REGION || 'auto',
        AWS_EC2_METADATA_DISABLED: 'true',
        AWS_RETRY_MODE: 'standard',
        AWS_MAX_ATTEMPTS: '5',
      },
    },
  );
}
function aws(args, config) {
  const r = awsCommand(args, config);
  if (r.error) throw r.error;
  if (r.status !== 0) throw Error(`Model bucket upload failed (${r.status})`);
}
function alreadyUploaded(key, entry, config) {
  const r = awsCommand(
    [
      's3api',
      'head-object',
      '--bucket',
      config.bucket,
      '--key',
      key,
      '--output',
      'json',
    ],
    config,
    'pipe',
  );
  if (r.error) throw r.error;
  if (r.status !== 0) return false;
  try {
    const e = JSON.parse(r.stdout);
    return (
      e.ContentLength === entry.bytes && e.Metadata?.sha256 === entry.sha256
    );
  } catch {
    return false;
  }
}
async function verifyWithRetry(url, name, entry, origin) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      return await verifyHttpAsset(url, name, entry, { origin });
    } catch (e) {
      if (attempt === 4) throw e;
      console.warn(`Public verification ${name} (${attempt}/4): ${e.message}`);
      await delay(3000 * attempt);
    }
  }
}

export async function verifyHttpAsset(
  url,
  name,
  entry,
  { origin, fetcher = fetch } = {},
) {
  const response = await fetcher(url, {
    headers: origin ? { Origin: origin } : {},
    signal: AbortSignal.timeout(900000),
    cache: 'no-store',
  });
  if (!response.ok || !response.body)
    throw Error(`${url}: HTTP ${response.status}`);
  const type = (response.headers.get('content-type') || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (
    !type ||
    type === 'text/html' ||
    (/\.m?js$/.test(name) &&
      ![
        'application/javascript',
        'text/javascript',
        'application/ecmascript',
        'text/ecmascript',
      ].includes(type)) ||
    (name.endsWith('.wasm') && type !== 'application/wasm') ||
    (name.endsWith('.json') && type !== 'application/json')
  ) {
    await response.body.cancel();
    throw Error(`Incorrect Content-Type ${type || '(missing)'}: ${url}`);
  }
  if (
    origin &&
    !['*', origin].includes(response.headers.get('access-control-allow-origin'))
  ) {
    await response.body.cancel();
    throw Error(`Missing CORS permission for ${origin}: ${url}`);
  }
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of response.body) {
    hash.update(chunk);
    bytes += chunk.length;
    if (bytes > entry.bytes) throw Error(`Unexpected size: ${url}`);
  }
  if (bytes !== entry.bytes || hash.digest('hex') !== entry.sha256)
    throw Error(`Served asset integrity mismatch: ${url}`);
}
async function verifyHttpInventory(root, inventory, origin) {
  for (const [name, entry] of Object.entries(inventory)) {
    await verifyWithRetry(new URL(name, root), name, entry, origin);
    console.log('Verified HTTP ' + name);
  }
}
function digest(data) {
  return {
    bytes: Buffer.byteLength(data),
    sha256: createHash('sha256').update(data).digest('hex'),
  };
}
async function mirror(directory, inventory, config, site) {
  const body = JSON.stringify(inventory, null, 2) + '\n',
    revision = digest(body).sha256;
  // Revision-specific immutable URLs ensure an older published app never sees newer model bytes.
  const prefix = 'visionlab/' + revision + '/vision-assets/',
    root = new URL(prefix, config.root).href;
  const origin = new URL(site).origin;
  for (const [name, entry] of Object.entries(inventory)) {
    const url = new URL(name, root);
    const key = config.keyPrefix + prefix + name;
    if (!alreadyUploaded(key, entry, config)) {
      console.log('Publishing ' + name);
      aws(
        [
          's3',
          'cp',
          join(directory, name),
          `s3://${config.bucket}/${key}`,
          '--content-type',
          assetMime(name),
          '--metadata',
          `sha256=${entry.sha256}`,
          '--cache-control',
          'public,max-age=31536000,immutable',
          '--only-show-errors',
        ],
        config,
      );
    }
    await verifyWithRetry(url, name, entry, origin);
  }
  // Publish the inventory last: no partially uploaded pack is announced to clients.
  const manifest = join(directory, 'manifest.json');
  await writeFile(manifest, body);
  aws(
    [
      's3',
      'cp',
      manifest,
      `s3://${config.bucket}/${config.keyPrefix}${prefix}manifest.json`,
      '--content-type',
      'application/json',
      '--cache-control',
      'public,max-age=31536000,immutable',
      '--only-show-errors',
    ],
    config,
  );
  await verifyWithRetry(
    new URL('manifest.json', root),
    'manifest.json',
    digest(body),
    origin,
  );
  return root;
}
export async function stageAssets(directory, output, inventory, externalRoot) {
  const destination = join(output, 'vision-assets');
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  // The OCR classic worker must remain same-origin, even with a remote model pack.
  for (const name of externalRoot
    ? [OCR_WORKER].filter((n) => inventory[n])
    : Object.keys(inventory)) {
    const target = join(destination, name);
    await mkdir(dirname(target), { recursive: true });
    await cp(join(directory, name), target);
  }
  await writeFile(
    join(destination, 'manifest.json'),
    JSON.stringify(inventory, null, 2) + '\n',
  );
}
export async function directoryBytes(directory) {
  let total = 0;
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, item.name);
    if (item.isSymbolicLink())
      throw Error('Symlink in Pages artifact: ' + path);
    if (item.isDirectory()) total += await directoryBytes(path);
    else if (item.isFile()) total += (await stat(path)).size;
    else throw Error('Unsupported Pages entry: ' + path);
  }
  return total;
}
async function prepare() {
  const flags = pagesFlags(),
    config = mirrorConfig(process.env),
    site = process.env.VITE_SITE_URL;
  if (!site) throw Error('Missing VITE_SITE_URL');
  if (flags.includes('--all') && !config)
    throw Error(
      'All models exceed GitHub Pages capacity. Configure external model hosting (see docs/pages-deployment.md).',
    );
  const plan = assetPlan(flags);
  await installAssets(source, plan);
  const inventory = await verifiedInventory(source, plan);
  if (!config && inventoryBytes(inventory) >= PAGES_LIMIT)
    throw Error(
      'Model pack exceeds Pages 1 GB limit; configure external model hosting.',
    );
  // Store the exact selection, not stale entries restored from a model cache.
  const body = JSON.stringify(inventory, null, 2) + '\n';
  await writeFile(join(source, 'manifest.json'), body);
  const externalRoot = config
    ? await mirror(source, inventory, config, site)
    : '';
  const publicDir = join(web, 'public'),
    staging = join(web, '.pages-public');
  await rm(staging, { recursive: true, force: true });
  await cp(publicDir, staging, {
    recursive: true,
    filter: (path) => path !== source && !path.startsWith(source + '/'),
  });
  if (process.env.GITHUB_ENV)
    await writeFile(
      process.env.GITHUB_ENV,
      `VITE_VISION_ASSET_URL=${externalRoot}\nVISIONLAB_PAGES_BUILD=1\n`,
      { flag: 'a' },
    );
  else console.log(`VITE_VISION_ASSET_URL=${externalRoot}`);
  console.log(
    `Prepared ${plan.length} assets (${inventoryBytes(inventory)} bytes)${externalRoot ? ' on external host' : ''}`,
  );
}
async function stage() {
  const inventory = await verifiedInventory(source, assetPlan(pagesFlags()));
  await stageAssets(source, dist, inventory, process.env.VITE_VISION_ASSET_URL);
  // Add a small immutable verification record for live deployment checks.
  const shell = await readFile(join(dist, 'index.html'));
  await writeFile(
    join(dist, 'vision-deployment.json'),
    JSON.stringify(
      {
        revision: process.env.GITHUB_SHA || 'local',
        deploymentId: process.env.GITHUB_RUN_ID
          ? `${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}`
          : 'local',
        modelRoot: process.env.VITE_VISION_ASSET_URL || null,
        index: digest(shell),
      },
      null,
      2,
    ) + '\n',
  );
  const bytes = await directoryBytes(dist);
  if (bytes >= PAGES_LIMIT)
    throw Error(
      `Pages site is ${bytes} bytes, exceeds safe 1 GB limit. Configure external model hosting.`,
    );
  console.log(`Pages artifact: ${bytes} bytes`);
}
async function live(site, expectedRevision, expectedDeployment) {
  const root = publicRoot(site);
  let deployment;
  for (let attempt = 1; attempt <= 12; attempt++) {
    try {
      const r = await fetch(
        new URL(
          'vision-deployment.json?revision=' +
            encodeURIComponent(expectedDeployment || expectedRevision),
          root,
        ),
        { cache: 'no-store', signal: AbortSignal.timeout(30000) },
      );
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      deployment = await r.json();
      if (
        deployment.revision !== expectedRevision ||
        (expectedDeployment && deployment.deploymentId !== expectedDeployment)
      )
        throw Error('Published revision has not propagated');
      break;
    } catch (e) {
      if (attempt === 12) throw e;
      await delay(10000);
    }
  }
  const inventoryResponse = await fetch(
    new URL('vision-assets/manifest.json', root),
    { cache: 'no-store', signal: AbortSignal.timeout(30000) },
  );
  if (!inventoryResponse.ok)
    throw Error('Published model manifest unavailable');
  const body = await inventoryResponse.text(),
    inventory = JSON.parse(body);
  const plan = assetPlan(pagesFlags());
  for (const [name, url] of plan) {
    const e = inventory[name];
    if (
      !e ||
      e.url !== url ||
      !Number.isSafeInteger(e.bytes) ||
      e.bytes <= 0 ||
      !/^[a-f0-9]{64}$/.test(e.sha256)
    )
      throw Error('Published inventory missing ' + name);
  }
  if (Object.keys(inventory).length !== plan.length)
    throw Error('Unexpected published inventory entries');
  const app = await fetch(new URL('index.html', root), {
    cache: 'no-store',
    signal: AbortSignal.timeout(30000),
  });
  if (
    !app.ok ||
    digest(Buffer.from(await app.arrayBuffer())).sha256 !==
      deployment.index.sha256
  )
    throw Error('Published index does not match build');
  for (const path of [
    'object-detection/',
    'object-counter/',
    'photo-organizer/',
    'settings/',
    'sw.js',
    'manifest.webmanifest',
    'vision-worker.js',
    'yolox-runtime.mjs',
  ]) {
    const r = await fetch(new URL(path, root), {
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) throw Error(`Published route ${path}: ${r.status}`);
    await r.arrayBuffer();
  }
  const modelRoot = deployment.modelRoot
    ? publicRoot(deployment.modelRoot)
    : new URL('vision-assets/', root).href;
  if (deployment.modelRoot) {
    await verifyHttpAsset(
      new URL('manifest.json', modelRoot),
      'manifest.json',
      digest(body),
      { origin: new URL(root).origin },
    );
    if (inventory[OCR_WORKER])
      await verifyHttpAsset(
        new URL('vision-assets/' + OCR_WORKER, root),
        OCR_WORKER,
        inventory[OCR_WORKER],
      );
  }
  // The external pack was already verified over HTTP before the Pages build. For same-origin
  // hosting, verify every published byte here, not just HEAD responses or local build files.
  if (!deployment.modelRoot) await verifyHttpInventory(modelRoot, inventory);
  else {
    const [name, entry] = Object.entries(inventory)[0];
    await verifyHttpAsset(new URL(name, modelRoot), name, entry, {
      origin: new URL(root).origin,
    });
  }
  console.log('Live Pages deployment and model serving verified.');
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const command = process.argv[2];
  if (command === 'prepare') await prepare();
  else if (command === 'stage') await stage();
  else if (command === 'live')
    await live(process.argv[3], process.argv[4], process.argv[5]);
  else if (command === 'flags') console.log(pagesFlags().join(' '));
  else throw Error('Use prepare, stage, live or flags');
}
