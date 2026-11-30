import { useEffect, useRef, useState } from 'react';
import {
  loadQueueArchive,
  saveQueueArchive,
  queueArchiveFingerprint,
  inspectQueueArchive,
} from './queue-archive';
import type { FileScheduler } from './file-scheduler';
/** Explicit opt-in. Only one write runs at a time; newer snapshots coalesce.
 * Progress ticks do not write blobs or metadata. Failed writes are not retried silently. */
export function useQueueArchive(
  queue: FileScheduler<File>,
  key: string | undefined,
  validate?: (files: File[]) => string[],
) {
  const [enabledKey, setEnabledKey] = useState<string | undefined>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [saved, setSaved] = useState(false),
    [saving, setSaving] = useState(false);
  const enabled = !!key && enabledKey === key;
  const revision = useRef(0),
    fingerprint = useRef(''),
    session = useRef(0),
    live = useRef(false);
  const validateRef = useRef(validate);
  validateRef.current = validate;
  const writer = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      session.current++;
    };
  }, []);
  useEffect(() => {
    setEnabledKey(undefined);
    setSaved(false);
    setError('');
    setBusy(false);
    setSaving(false);
    revision.current = 0;
    fingerprint.current = '';
    session.current++;
    if (!key) return;
    let cancelled = false;
    void inspectQueueArchive(key)
      .then((s) => {
        if (!cancelled) setSaved(s.count > 0);
      })
      .catch((e) => {
        if (!cancelled) setError(String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [key]);
  async function enable() {
    if (!key || busy || enabled) return;
    const token = ++session.current;
    setBusy(true);
    setError('');
    try {
      await writer.current;
      const previous = await loadQueueArchive(key);
      if (!live.current || token !== session.current) return;
      if (previous.jobs.length) {
        if (queue.getSnapshot().length)
          throw new Error(
            'Clear the current queue before restoring saved files',
          );
        const errors = validateRef.current?.(previous.jobs.map((j) => j.file));
        if (errors?.length) throw new Error(errors.join(' · '));
        queue.restore(previous.jobs);
      }
      revision.current = previous.revision;
      fingerprint.current = '';
      setEnabledKey(key);
      setSaved(previous.jobs.length > 0);
    } catch (e) {
      if (live.current && token === session.current) setError(String(e));
    } finally {
      if (live.current && token === session.current) setBusy(false);
    }
  }
  async function forget() {
    if (!key || busy) return;
    const token = ++session.current;
    setEnabledKey(undefined);
    setBusy(true);
    setError('');
    try {
      await writer.current;
      const previous = await inspectQueueArchive(key);
      if (!live.current || token !== session.current) return;
      await saveQueueArchive(key, previous.revision, []);
      if (live.current && token === session.current) setSaved(false);
    } catch (e) {
      if (live.current && token === session.current) setError(String(e));
    } finally {
      if (live.current && token === session.current) setBusy(false);
    }
  }
  useEffect(() => {
    if (!enabled || !key) return;
    const token = session.current;
    let pending: ReturnType<typeof queue.getSnapshot> | undefined,
      writing = false,
      failed = false;
    let rev = revision.current,
      last = fingerprint.current;
    const flush = () => {
      if (failed || token !== session.current) return;
      const next = queue.getSnapshot();
      pending = next;
      if (writing) return;
      if (queueArchiveFingerprint(next) === last) {
        pending = undefined;
        return;
      }
      writing = true;
      if (live.current) setSaving(true);
      writer.current = writer.current
        .then(async () => {
          while (pending) {
            const jobs = pending;
            pending = undefined;
            const signature = queueArchiveFingerprint(jobs);
            if (signature === last) continue;
            rev = await saveQueueArchive(key, rev, jobs);
            last = signature;
            if (token === session.current) {
              revision.current = rev;
              fingerprint.current = last;
              if (live.current) setSaved(jobs.length > 0);
            }
          }
        })
        .catch((e) => {
          failed = true;
          pending = undefined;
          if (live.current && token === session.current) {
            setError(String(e));
            setEnabledKey(undefined);
          }
        })
        .finally(() => {
          writing = false;
          if (live.current && token === session.current) setSaving(false);
          if (pending && !failed && token === session.current) flush();
        });
    };
    const unsub = queue.subscribe(flush);
    flush();
    return unsub;
  }, [enabled, key, queue]);
  return { enabled, busy, error, saved, saving, enable, forget };
}
