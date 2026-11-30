// Optional browser integration test. Run only on the existing development origin.
// Test-only fixture files; no user files or microphone/camera permissions are used.
import {
  inspectQueueArchive,
  loadQueueArchive,
  saveQueueArchive,
} from '../src/template/forms/queue-archive.ts';
import { RecordingSink } from '../src/template/forms/recording-sink.ts';

export async function runStorageMediaBrowserTest() {
  const key = `test-storage-media-${crypto.randomUUID()}`;
  const check = (condition: boolean, message: string) => {
    if (!condition) throw new Error(message);
  };
  let revision = 0;
  try {
    const file = new File(['test-only content'], 'fixture.txt', {
      type: 'text/plain',
      lastModified: 123,
    });
    const jobs = [
      {
        id: 'a',
        file,
        status: 'running' as const,
        attempts: 2,
        priority: 3,
        progress: 0.8,
      },
      {
        id: 'b',
        file: new File(['result'], 'done.txt'),
        status: 'done' as const,
        attempts: 1,
        priority: 0,
        progress: 1,
        result: 'digest',
      },
    ];
    revision = await saveQueueArchive(key, 0, jobs);
    check((await inspectQueueArchive(key)).count === 2, 'Archive count');
    const recovered = await loadQueueArchive(key);
    check(
      recovered.revision === revision &&
        recovered.jobs[0]?.status === 'ready' &&
        recovered.jobs[0]?.attempts === 2,
      'Interrupted job recovery',
    );
    check(
      (await recovered.jobs[0]?.file.text()) === 'test-only content' &&
        recovered.jobs[0]?.file.lastModified === 123,
      'File bytes and metadata',
    );
    check(recovered.jobs[1]?.result === 'digest', 'Completed result');
    const stale = revision;
    revision = await saveQueueArchive(key, revision, recovered.jobs.slice(1));
    let conflict = false;
    try {
      await saveQueueArchive(key, stale, []);
    } catch {
      conflict = true;
    }
    check(
      conflict && (await loadQueueArchive(key)).jobs.length === 1,
      'Stale revision cannot overwrite',
    );
  } finally {
    if (revision) await saveQueueArchive(key, revision, []);
  }
  check((await inspectQueueArchive(key)).count === 0, 'Archive deletion');
  const root = await navigator.storage.getDirectory(),
    name = `test-recording-${crypto.randomUUID()}.tmp`;
  const handle = await root.getFileHandle(name, { create: true });
  try {
    const sink = new RecordingSink(await handle.createWritable(), 1024);
    await Promise.all([
      sink.push(new Blob(['first-'])),
      sink.push(new Blob(['second'])),
    ]);
    await sink.finish();
    const file = await handle.getFile();
    check(
      (await file.text()) === 'first-second' && file.size === sink.bytes,
      'Ordered disk commit',
    );
    const interrupted = new RecordingSink(await handle.createWritable(), 4);
    let rejected = false;
    try {
      await interrupted.push(new Blob(['overflow']));
    } catch {
      rejected = true;
    }
    await interrupted.abort();
    check(
      rejected && (await (await handle.getFile()).text()) === 'first-second',
      'Failed recording preserves committed file',
    );
  } finally {
    await root.removeEntry(name);
  }
  return { archive: 'passed', diskWriter: 'passed' };
}
