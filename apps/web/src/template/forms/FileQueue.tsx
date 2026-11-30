import './rich-editor.css';
import './file-queue.css';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { FileDropzone, NumericInput } from './controls';
import { Progress } from '@/template/shadcn/progress';
import {
  detectFileType,
  sha256File,
  type DetectedFileType,
  type ProcessingContext,
} from './file-queue-model';
import {
  defaultConcurrency,
  FileScheduler,
  type QueueStatus,
} from './file-scheduler';
import { FileInspector } from './FileInspector';
import { useQueueArchive } from './useQueueArchive';
import { useConfirm } from '../ui/ConfirmProvider';
import { validateFiles } from './model';
export type FileProcessor = (
  file: File,
  signal: AbortSignal,
  onProgress: (fraction: number | null) => void,
  context: ProcessingContext,
) => Promise<string | void>;
export function FileQueue({
  locale = 'en',
  process = sha256File,
  accept,
  maxBytes,
  maxCount,
  onComplete,
  concurrency: initialConcurrency,
  storageKey,
}: {
  locale?: string;
  process?: FileProcessor;
  accept?: string;
  maxBytes?: number;
  maxCount?: number;
  onComplete?: (file: File, result: string | void) => void;
  concurrency?: number;
  storageKey?: string;
}) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b);
  const [concurrency, setConcurrency] = useState(
    initialConcurrency ??
      defaultConcurrency(
        typeof navigator === 'undefined'
          ? undefined
          : navigator.hardwareConcurrency,
      ),
  );
  const callbacks = useRef({ process, onComplete });
  callbacks.current = { process, onComplete };
  const [queue] = useState(
    () =>
      new FileScheduler<File>(
        (file, signal, progress, context) =>
          callbacks.current.process(file, signal, progress, context),
        concurrency,
        (file, result) => callbacks.current.onComplete?.(file, result),
      ),
  );
  const archive = useQueueArchive(queue, storageKey, (files) =>
    validateFiles(files, { accept, maxBytes, maxCount }),
  );
  const confirm = useConfirm();
  const jobs = useSyncExternalStore(
    queue.subscribe,
    queue.getSnapshot,
    queue.getSnapshot,
  );
  const [quota, setQuota] = useState<{
      usage?: number;
      quota?: number;
      persisted?: boolean;
    }>(),
    [quotaError, setQuotaError] = useState('');
  const [message, setMessage] = useState(''),
    [types, setTypes] = useState<Record<string, DetectedFileType | undefined>>(
      {},
    );
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      queue.cancelAll();
    };
  }, [queue]);
  useEffect(() => queue.setConcurrency(concurrency), [queue, concurrency]);
  const fmt = new Intl.NumberFormat(locale),
    labels: Record<QueueStatus, string> = {
      ready: t('آماده', 'Ready'),
      running: t('در حال پردازش', 'Processing'),
      paused: t('مکث', 'Paused'),
      done: t('تکمیل', 'Done'),
      error: t('خطا', 'Error'),
      cancelled: t('لغوشده', 'Cancelled'),
    };
  const duplicateIds = useMemo(() => {
    const seen = new Map<string, string>(),
      dupes = new Set<string>();
    if (process !== sha256File) return dupes;
    for (const job of jobs) {
      if (job.status !== 'done' || !job.result) continue;
      if (seen.has(job.result)) dupes.add(job.id);
      else seen.set(job.result, job.id);
    }
    return dupes;
  }, [jobs, process]);
  function add(files: File[]) {
    if (archive.busy) return;
    const errors = validateFiles([...jobs.map((j) => j.file), ...files], {
      accept,
      maxBytes,
      maxCount,
    });
    if (errors.length) {
      setMessage(errors.join(' · '));
      return;
    }
    setMessage('');
    const ids = queue.add(files);
    files.forEach((file, i) => {
      void detectFileType(file)
        .then((type) => {
          if (mounted.current) setTypes((old) => ({ ...old, [ids[i]!]: type }));
        })
        .catch(() => {});
    });
  }
  async function refreshQuota(requestPersistence = false) {
    setQuotaError('');
    try {
      if (!navigator.storage?.estimate)
        throw new Error(
          t(
            'برآورد فضای ذخیره در دسترس نیست.',
            'Storage estimation is unavailable.',
          ),
        );
      const persisted =
        requestPersistence && navigator.storage.persist
          ? await navigator.storage.persist()
          : await navigator.storage.persisted?.();
      const { usage, quota } = await navigator.storage.estimate();
      if (mounted.current) setQuota({ usage, quota, persisted });
    } catch (error) {
      if (mounted.current) setQuotaError(String(error));
    }
  }
  const ready = jobs.some((j) => j.status === 'ready'),
    running = queue.isRunning(),
    paused = queue.isPaused();
  return (
    <section className="file-queue ds-file-queue">
      <FileDropzone
        disabled={archive.busy}
        locale={locale}
        value={[]}
        onChange={add}
        multiple
        accept={accept}
        maxBytes={maxBytes}
        maxCount={maxCount}
      />
      {storageKey && (
        <div className="ds-queue-storage">
          <div>
            <strong>{t('ذخیره محلی صف', 'Local queue storage')}</strong>
            <small>
              {archive.enabled
                ? archive.saving
                  ? t('در حال ذخیره…', 'Saving…')
                  : t(
                      'ذخیره خودکار فعال است؛ فایل‌ها در همین مرورگر می‌مانند.',
                      'Autosave enabled; files remain in this browser.',
                    )
                : t(
                    'اختیاری؛ فایل‌ها و وضعیت صف در مرورگر ذخیره می‌شوند.',
                    'Optional; stores files and queue state in this browser.',
                  )}
            </small>
          </div>
          <div className="tpl-row">
            <Button
              type="button"
              variant="outline"
              disabled={archive.busy || archive.enabled}
              onClick={() => void archive.enable()}
            >
              {archive.saved
                ? t('بازیابی صف ذخیره‌شده', 'Restore saved queue')
                : t('فعال‌سازی ذخیره', 'Enable storage')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={archive.busy || (!archive.saved && !archive.enabled)}
              onClick={async () => {
                if (
                  await confirm({
                    title: t('پاک کردن صف ذخیره‌شده', 'Erase saved queue'),
                    destructive: true,
                    description: t(
                      'نسخه ذخیره‌شده و فایل‌های آن از حافظه مرورگر حذف می‌شوند. صف فعلی باقی می‌ماند.',
                      'The saved copy and its files will be removed from browser storage. The current queue is retained.',
                    ),
                  })
                )
                  await archive.forget();
              }}
            >
              {t('پاک کردن نسخه ذخیره‌شده', 'Erase saved copy')}
            </Button>
          </div>
          {archive.error && (
            <p role="alert" className="tpl-error">
              {archive.error}
            </p>
          )}
          <div className="tpl-row">
            <Button
              type="button"
              variant="ghost"
              onClick={() => void refreshQuota()}
            >
              {t('بررسی فضای ذخیره', 'Check storage')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={quota?.persisted === true}
              onClick={() => void refreshQuota(true)}
            >
              {t('درخواست ذخیره پایدار مرورگر', 'Request persistent storage')}
            </Button>
          </div>
          {quota && (
            <small role="status">
              {t('مصرف تقریبی کل سایت', 'Estimated origin usage')}:{' '}
              {quota.usage === undefined ? '—' : fmt.format(quota.usage)} B /{' '}
              {quota.quota === undefined ? '—' : fmt.format(quota.quota)} B ·{' '}
              {quota.persisted === true
                ? t('پایدار', 'Persistent')
                : t(
                    'ممکن است مرورگر داده را پاک کند',
                    'Browser may evict data',
                  )}
            </small>
          )}
          {quotaError && (
            <p role="alert" className="tpl-error">
              {quotaError}
            </p>
          )}
        </div>
      )}
      {message && (
        <p className="tpl-error" role="alert">
          {message}
        </p>
      )}
      <div className="ds-queue-header">
        <div>
          <strong>{t('صف پردازش', 'Processing queue')}</strong>
          <small>
            {fmt.format(jobs.filter((j) => j.status === 'done').length)} /{' '}
            {fmt.format(jobs.length)} {t('تکمیل‌شده', 'completed')}
          </small>
        </div>
        <div className="ds-queue-concurrency">
          <label>{t('پردازش همزمان', 'Concurrency')}</label>
          <NumericInput
            aria-label={t('پردازش همزمان', 'Concurrency')}
            locale={locale}
            integer
            min={1}
            value={concurrency}
            onChange={(v) => {
              if (v !== undefined && Number.isSafeInteger(v)) setConcurrency(v);
            }}
          />
        </div>
      </div>
      <div className="queue-toolbar">
        <Button
          type="button"
          disabled={!ready && !paused}
          onClick={() => queue.start()}
        >
          <Play size={16} />
          {paused ? t('ادامه', 'Resume') : t('اجرای صف', 'Run queue')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={paused || !running}
          onClick={() => queue.pause()}
        >
          <Pause size={16} />
          {t('مکث صف', 'Pause queue')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!running && !ready}
          onClick={() => queue.cancelAll()}
        >
          <Square size={16} />
          {t('لغو همه', 'Cancel all')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={!jobs.some((j) => j.status === 'done')}
          onClick={() => queue.clearCompleted()}
        >
          {t('پاک‌کردن تکمیل‌شده‌ها', 'Clear completed')}
        </Button>
      </div>
      {!jobs.length && (
        <p className="tpl-empty">
          {t('فایلی در صف نیست.', 'The queue is empty.')}
        </p>
      )}
      {jobs.map((j, i) => {
        const busy = j.status === 'running' || j.status === 'paused';
        return (
          <article key={j.id} className="ds-queue-job">
            <div className="ds-queue-job-heading">
              <div>
                <bdi title={j.file.name}>{j.file.name}</bdi>
                <small>
                  {fmt.format(j.file.size)} B · {labels[j.status]}
                  {types[j.id] ? ` · ${types[j.id]?.signature}` : ''}
                </small>
              </div>
              <div className="tpl-row">
                <FileInspector file={j.file} locale={locale} />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={i === 0 || busy}
                  aria-label={t('انتقال به بالا', 'Move earlier')}
                  onClick={() => queue.reorder(j.id, jobs[i - 1]!.id)}
                >
                  <ArrowUp size={15} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={i === jobs.length - 1 || busy}
                  aria-label={t('انتقال به پایین', 'Move later')}
                  onClick={() => queue.reorder(j.id, jobs[i + 1]!.id)}
                >
                  <ArrowDown size={15} />
                </Button>
                {busy || j.status === 'ready' ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('لغو فایل', 'Cancel file')}
                    onClick={() => queue.cancel(j.id)}
                  >
                    <Square size={15} />
                  </Button>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={j.status === 'done'}
                      aria-label={t('تلاش دوباره', 'Retry file')}
                      onClick={() => {
                        queue.retry(j.id);
                        if (!queue.isPaused()) queue.start();
                      }}
                    >
                      <RotateCcw size={15} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('حذف فایل', 'Remove file')}
                      onClick={() => queue.remove(j.id)}
                    >
                      <Trash2 size={15} />
                    </Button>
                  </>
                )}
              </div>
            </div>
            {j.status === 'ready' && (
              <div className="ds-queue-priority">
                <label>{t('اولویت', 'Priority')}</label>
                <NumericInput
                  integer
                  aria-label={t('اولویت', 'Priority')}
                  value={j.priority}
                  onChange={(n) => {
                    if (n !== undefined) queue.priority(j.id, n);
                  }}
                />
              </div>
            )}
            {busy &&
              (j.progress === null ? (
                <small role="status">{t('در حال محاسبه…', 'Computing…')}</small>
              ) : (
                <Progress value={j.progress * 100} />
              ))}
            {j.result && <code dir="ltr">{j.result}</code>}
            {duplicateIds.has(j.id) && (
              <small role="status">
                {t(
                  'محتوا با فایل دیگری یکسان است (SHA-256).',
                  'Content matches another file (SHA-256).',
                )}
              </small>
            )}
            {j.error && (
              <small role="alert" className="tpl-error">
                {j.error}
              </small>
            )}
          </article>
        );
      })}
      <small className="ds-queue-note">
        {t(
          'مکث، شروع کارهای جدید را متوقف می‌کند. پردازش‌های دارای Checkpoint نیز مکث می‌کنند.',
          'Pause stops dispatching new jobs. Processors with checkpoints also pause.',
        )}
      </small>
    </section>
  );
}
