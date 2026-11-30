import './rich-editor.css';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui/Button';
import { SelectField } from '../ui/SelectField';
import { Checkbox } from '../ui/checkbox';
import { NumericInput } from './controls';
import {
  RecordingSink,
  defaultRecordingSettings,
  buildCaptureConstraints,
  recorderCandidates,
  recordingExtension,
  type RecordingSettings,
} from './recording-sink';

type SavePicker = (options: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<FileSystemFileHandle>;
type Mode = 'camera' | 'microphone' | 'screen';
type Phase = 'idle' | 'starting' | 'recording' | 'paused' | 'saving';
type Session = {
  recorder: MediaRecorder;
  sink?: RecordingSink;
  handle?: FileSystemFileHandle;
  chunks: Blob[];
  bytes: number;
  discard: boolean;
  error?: string;
  started: number;
  prior: number;
};
const savePicker = () =>
  typeof window === 'undefined'
    ? undefined
    : (window as Window & { showSaveFilePicker?: SavePicker })
        .showSaveFilePicker;
export function MediaRecorderInput({
  mode,
  locale = 'en',
  disabled,
  onChange,
  maxBytes,
  maxSeconds,
  maxPendingBytes = 32 * 1024 * 1024,
}: {
  mode: Mode;
  locale?: string;
  disabled?: boolean;
  onChange: (file: File) => void;
  maxBytes?: number;
  maxSeconds?: number;
  maxPendingBytes?: number;
}) {
  const t = (a: string, b: string) => (locale.startsWith('fa') ? a : b),
    dir = /^(fa|ar|he|ur)(-|$)/i.test(locale) ? 'rtl' : 'ltr';
  const [stream, setStream] = useState<MediaStream | null>(null),
    [devices, setDevices] = useState<MediaDeviceInfo[]>([]),
    [camera, setCamera] = useState(''),
    [mic, setMic] = useState(''),
    [phase, setPhase] = useState<Phase>('idle'),
    [connecting, setConnecting] = useState(false),
    [error, setError] = useState(''),
    [elapsed, setElapsed] = useState(0),
    [bytes, setBytes] = useState(0),
    [result, setResult] = useState<File | null>(null),
    [url, setUrl] = useState('');
  const [settings, setSettings] = useState<RecordingSettings>(
      defaultRecordingSettings,
    ),
    [destination, setDestination] = useState('memory'),
    [advanced, setAdvanced] = useState(false),
    [level, setLevel] = useState(0);
  const active = useRef<MediaStream | null>(null),
    session = useRef<Session | null>(null),
    alive = useRef(true),
    generation = useRef(0),
    preview = useRef<HTMLVideoElement>(null),
    phaseRef = useRef<Phase>('idle'),
    callback = useRef(onChange);
  callback.current = onChange;
  const video = mode !== 'microphone',
    formats =
      typeof MediaRecorder === 'undefined'
        ? []
        : recorderCandidates(video, (m) => MediaRecorder.isTypeSupported(m));
  function transition(next: Phase) {
    phaseRef.current = next;
    if (alive.current) setPhase(next);
  }
  function release() {
    const old = active.current;
    active.current = null;
    old?.getTracks().forEach((track) => track.stop());
    if (alive.current) setStream(null);
  }
  function elapsedMs(s: Session) {
    return s.prior + (s.started ? performance.now() - s.started : 0);
  }
  function finishClock(s: Session) {
    s.prior = elapsedMs(s);
    s.started = 0;
    if (alive.current) setElapsed(Math.floor(s.prior / 1000));
  }
  function stop(cancel = false, reason?: string) {
    const s = session.current;
    if (!s) {
      generation.current++;
      release();
      transition('idle');
      return;
    }
    if (cancel || reason) {
      s.discard = true;
      s.error = reason;
      if (reason && alive.current) setError(reason);
    }
    finishClock(s);
    transition('saving');
    if (s.recorder.state !== 'inactive') s.recorder.stop();
  }
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      generation.current++;
      const s = session.current;
      if (s) {
        s.discard = true;
        if (s.recorder.state !== 'inactive') s.recorder.stop();
      }
      release();
    };
  }, []);
  useEffect(() => {
    if (preview.current) {
      preview.current.srcObject = stream;
      if (stream) void preview.current.play().catch(() => {});
    }
  }, [stream]);
  useEffect(() => {
    if (!result) {
      setUrl('');
      return;
    }
    const next = URL.createObjectURL(result);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [result]);
  useEffect(() => {
    if (
      !stream?.getAudioTracks().length ||
      typeof AudioContext === 'undefined'
    ) {
      setLevel(0);
      return;
    }
    let context: AudioContext | undefined,
      frame = 0,
      source: MediaStreamAudioSourceNode | undefined;
    try {
      context = new AudioContext();
      source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      let previous = 0;
      const measure = (time: number) => {
        if (time - previous >= 100) {
          previous = time;
          analyser.getFloatTimeDomainData(data);
          let squares = 0;
          for (const sample of data) squares += sample * sample;
          setLevel(Math.min(1, Math.sqrt(squares / data.length)));
        }
        frame = requestAnimationFrame(measure);
      };
      void context.resume().catch(() => {});
      frame = requestAnimationFrame(measure);
    } catch {
      /* Recording can still work without the meter. */
    }
    return () => {
      cancelAnimationFrame(frame);
      source?.disconnect();
      void context?.close().catch(() => {});
    };
  }, [stream]);
  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = window.setInterval(() => {
      const s = session.current;
      if (!s) return;
      const ms = elapsedMs(s);
      setElapsed(Math.floor(ms / 1000));
      if (maxSeconds !== undefined && ms >= maxSeconds * 1000) stop();
    }, 200);
    return () => window.clearInterval(timer);
  }, [phase, maxSeconds]);
  useEffect(() => {
    if (!navigator.mediaDevices) return;
    let cancelled = false;
    const refresh = () => {
      void navigator.mediaDevices
        .enumerateDevices()
        .then((list) => {
          if (!cancelled) setDevices(list);
        })
        .catch(() => {});
    };
    refresh();
    navigator.mediaDevices.addEventListener('devicechange', refresh);
    return () => {
      cancelled = true;
      navigator.mediaDevices.removeEventListener('devicechange', refresh);
    };
  }, []);
  async function open() {
    const token = ++generation.current;
    setConnecting(true);
    setError('');
    try {
      if (!navigator.mediaDevices || typeof MediaRecorder === 'undefined')
        throw new Error(
          t(
            'مرورگر یا اتصال امن پشتیبانی نمی‌شود.',
            'Recording requires a supported browser and secure context.',
          ),
        );
      release();
      const constraints = buildCaptureConstraints(settings, mode, camera, mic);
      const source =
        mode === 'screen'
          ? await navigator.mediaDevices.getDisplayMedia({
              video: constraints.video || true,
              audio: constraints.audio,
            })
          : await navigator.mediaDevices.getUserMedia(constraints);
      if (!alive.current || token !== generation.current) {
        source.getTracks().forEach((track) => track.stop());
        return;
      }
      active.current = source;
      setStream(source);
      for (const track of source.getTracks())
        track.addEventListener(
          'ended',
          () => {
            if (active.current !== source) return;
            if (session.current) {
              stop(false);
              setError(
                t(
                  'منبع قطع شد؛ بخش ضبط‌شده ذخیره می‌شود.',
                  'Source disconnected; saving the recorded portion.',
                ),
              );
            } else {
              release();
              setError(
                t(
                  'منبع قطع شد؛ دوباره اتصال برقرار کنید.',
                  'Source disconnected; reconnect to continue.',
                ),
              );
            }
          },
          { once: true },
        );
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        if (alive.current && token === generation.current) setDevices(list);
      } catch {
        /* permission dependent */
      }
    } catch (e) {
      if (alive.current && token === generation.current) setError(String(e));
    } finally {
      if (alive.current && token === generation.current) setConnecting(false);
    }
  }
  async function start() {
    if (!active.current || phaseRef.current !== 'idle' || disabled) return;
    const token = ++generation.current,
      source = active.current;
    transition('starting');
    setError('');
    let sink: RecordingSink | undefined;
    let rawWriter: FileSystemWritableFileStream | undefined;
    try {
      buildCaptureConstraints(settings, mode, camera, mic);
      if (
        maxBytes !== undefined &&
        (!Number.isSafeInteger(maxBytes) || maxBytes <= 0)
      )
        throw new Error('Invalid recording size limit');
      if (
        maxSeconds !== undefined &&
        (!Number.isFinite(maxSeconds) || maxSeconds <= 0)
      )
        throw new Error('Invalid recording duration limit');
      const hasVideo = source.getVideoTracks().length > 0,
        mime =
          settings.mimeType ||
          recorderCandidates(hasVideo, (m) =>
            MediaRecorder.isTypeSupported(m),
          )[0] ||
          '';
      if (
        settings.mimeType &&
        !MediaRecorder.isTypeSupported(settings.mimeType)
      )
        throw new Error(
          t('فرمت پشتیبانی نمی‌شود.', 'Unsupported recording format.'),
        );
      const r = new MediaRecorder(source, {
        ...(mime ? { mimeType: mime } : {}),
        ...(hasVideo
          ? { videoBitsPerSecond: settings.videoBitsPerSecond }
          : {}),
        audioBitsPerSecond: settings.audioBitsPerSecond,
      });
      let handle: FileSystemFileHandle | undefined;
      if (destination === 'disk') {
        const picker = savePicker();
        if (!picker)
          throw new Error(
            t(
              'ذخیره مستقیم در این مرورگر در دسترس نیست.',
              'Direct file saving is unavailable in this browser.',
            ),
          );
        const actualMime = r.mimeType || mime;
        if (!actualMime)
          throw new Error(
            t('فرمت ضبط مشخص نیست.', 'Recording format is unknown.'),
          );
        const ext = recordingExtension(actualMime, hasVideo);
        handle = await picker.call(window, {
          suggestedName: `recording-${Date.now()}.${ext}`,
          types: [
            {
              description: t('فایل ضبط', 'Recording'),
              accept: { [actualMime.split(';')[0]!]: [`.${ext}`] },
            },
          ],
        });
        if (
          !alive.current ||
          generation.current !== token ||
          active.current !== source
        )
          throw new Error('Recording cancelled');
        rawWriter = await handle.createWritable();
        sink = new RecordingSink(rawWriter, maxPendingBytes, maxBytes);
      }
      if (
        !alive.current ||
        generation.current !== token ||
        active.current !== source
      )
        throw new Error('Recording cancelled');
      const s: Session = {
        recorder: r,
        sink,
        handle,
        chunks: [],
        bytes: 0,
        discard: false,
        started: 0,
        prior: 0,
      };
      session.current = s;
      setBytes(0);
      setElapsed(0);
      setResult(null);
      r.ondataavailable = (e) => {
        if (s.discard || !e.data.size) return;
        const chunk = e.data;
        if (maxBytes !== undefined && s.bytes + chunk.size > maxBytes) {
          stop(
            true,
            t(
              'حجم ضبط از حد مجاز عبور کرد.',
              'Recording exceeded the size limit.',
            ),
          );
          return;
        }
        s.bytes += chunk.size;
        if (alive.current) setBytes(s.bytes);
        if (s.sink) {
          void s.sink.push(chunk).catch((error) => {
            if (session.current === s && !s.discard) stop(true, String(error));
          });
        } else s.chunks.push(chunk);
      };
      r.onerror = () => stop(true, t('ضبط ناموفق بود.', 'Recording failed.'));
      r.onstop = () => {
        void (async () => {
          finishClock(s);
          transition('saving');
          release();
          try {
            if (s.discard || !s.bytes) {
              await s.sink?.abort();
              return;
            }
            let file: File;
            const type =
              r.mimeType ||
              mime ||
              s.chunks[0]?.type ||
              'application/octet-stream';
            if (s.sink && s.handle) {
              await s.sink.finish();
              if (s.discard || !alive.current) return;
              file = await s.handle.getFile();
              if (file.type !== type.split(';')[0])
                file = new File([file], file.name, {
                  type,
                  lastModified: file.lastModified,
                });
            } else
              file = new File(
                s.chunks,
                `recording-${Date.now()}.${recordingExtension(type, hasVideo)}`,
                { type },
              );
            if (alive.current && !s.discard) {
              setResult(file);
              callback.current(file);
            }
          } catch (e) {
            if (alive.current) setError(String(e));
          } finally {
            s.chunks = [];
            if (session.current === s) {
              session.current = null;
              transition('idle');
            }
          }
        })();
      };
      r.start(1000);
      s.started = performance.now();
      transition('recording');
    } catch (e) {
      session.current = null;
      try {
        if (sink) await sink.abort(e);
        else if (rawWriter) await rawWriter.abort(e);
      } catch {}
      if (alive.current && token === generation.current) {
        setError(String(e));
        transition('idle');
      }
    }
  }
  function pauseResume() {
    const s = session.current;
    if (!s) return;
    if (s.recorder.state === 'recording') {
      s.recorder.pause();
      finishClock(s);
      transition('paused');
    } else if (s.recorder.state === 'paused') {
      s.recorder.resume();
      s.started = performance.now();
      transition('recording');
    }
  }
  const inputs = (kind: MediaDeviceKind) => [
    { value: '', label: t('پیش‌فرض دستگاه', 'System default') },
    ...devices
      .filter((d) => d.kind === kind && d.deviceId)
      .map((d) => ({ value: d.deviceId, label: d.label || d.deviceId })),
  ];
  const locked = !!disabled || connecting || phase !== 'idle';
  const update = <K extends keyof RecordingSettings>(
    key: K,
    value: RecordingSettings[K],
  ) => setSettings((old) => ({ ...old, [key]: value }));
  const numeric = (
    key:
      | 'width'
      | 'height'
      | 'frameRate'
      | 'videoBitsPerSecond'
      | 'audioBitsPerSecond',
    label: string,
  ) => (
    <label className="tpl-field">
      <span>{label}</span>
      <NumericInput
        aria-label={label}
        locale={locale}
        integer
        min={1}
        disabled={locked}
        value={settings[key]}
        onChange={(v) => {
          if (v !== undefined) {
            if (key === 'width' || key === 'height' || key === 'frameRate')
              release();
            update(key, v);
          }
        }}
      />
    </label>
  );
  return (
    <section className="media-record" dir={dir}>
      <div className="tpl-two">
        <SelectField
          dir={dir}
          label={t('محل ذخیره', 'Storage destination')}
          value={destination}
          options={[
            {
              value: 'memory',
              label: t('حافظه موقت مرورگر', 'Browser memory'),
            },
            {
              value: 'disk',
              label: t('فایل مستقیم روی دیسک', 'Direct disk file'),
              disabled: !savePicker(),
            },
          ]}
          onChange={setDestination}
          disabled={locked}
        />
        <SelectField
          dir={dir}
          label={t('کدک ضبط', 'Recording codec')}
          value={settings.mimeType}
          options={[
            { value: '', label: t('انتخاب خودکار فرمت', 'Automatic format') },
            ...formats.map((m) => ({ value: m, label: m })),
          ]}
          onChange={(v) => update('mimeType', v)}
          disabled={locked}
        />
      </div>
      {destination === 'memory' && (
        <small>
          {t(
            'حالت حافظه برای ضبط کوتاه مناسب است.',
            'Memory mode is intended for short recordings.',
          )}
        </small>
      )}
      {mode !== 'screen' && devices.length > 0 && (
        <div className="tpl-two">
          {mode === 'camera' && (
            <SelectField
              dir={dir}
              label={t('دوربین', 'Camera')}
              value={camera}
              options={inputs('videoinput')}
              onChange={(v) => {
                release();
                setCamera(v);
              }}
              disabled={locked}
            />
          )}
          <SelectField
            dir={dir}
            label={t('میکروفون', 'Microphone')}
            value={mic}
            options={inputs('audioinput')}
            onChange={(v) => {
              release();
              setMic(v);
            }}
            disabled={locked}
          />
        </div>
      )}
      <Button
        type="button"
        variant="outline"
        aria-expanded={advanced}
        onClick={() => setAdvanced((v) => !v)}
      >
        {t('تنظیمات پیشرفته ضبط', 'Advanced recording settings')}
      </Button>
      {advanced && (
        <div className="tpl-stack">
          {video && (
            <div className="tpl-two">
              {numeric('width', t('عرض مطلوب تصویر', 'Requested width'))}
              {numeric('height', t('ارتفاع مطلوب تصویر', 'Requested height'))}
              {numeric(
                'frameRate',
                t('نرخ فریم مطلوب', 'Requested frame rate'),
              )}
              {numeric(
                'videoBitsPerSecond',
                t('بیت‌ریت تصویر (bps)', 'Video bitrate (bps)'),
              )}
            </div>
          )}
          {numeric(
            'audioBitsPerSecond',
            t('بیت‌ریت صدا (bps)', 'Audio bitrate (bps)'),
          )}
          {(
            ['echoCancellation', 'noiseSuppression', 'autoGainControl'] as const
          ).map((key, i) => (
            <label key={key} className="tpl-row">
              <Checkbox
                checked={settings[key]}
                disabled={locked}
                onCheckedChange={(v) => {
                  release();
                  update(key, v === true);
                }}
              />
              {
                [
                  t('حذف پژواک', 'Echo cancellation'),
                  t('کاهش نویز', 'Noise suppression'),
                  t('کنترل خودکار بهره', 'Automatic gain control'),
                ][i]
              }
            </label>
          ))}
          {stream && (
            <Button
              type="button"
              variant="outline"
              disabled={locked}
              onClick={release}
            >
              {t(
                'قطع اتصال برای اعمال تنظیمات دستگاه',
                'Disconnect to apply capture settings',
              )}
            </Button>
          )}
        </div>
      )}
      {stream && video && <video ref={preview} muted playsInline />}
      {stream?.getVideoTracks().length ? (
        <small dir="ltr">
          {stream.getVideoTracks()[0]?.getSettings().width ?? '—'} ×{' '}
          {stream.getVideoTracks()[0]?.getSettings().height ?? '—'} ·{' '}
          {stream.getVideoTracks()[0]?.getSettings().frameRate ?? '—'} fps
        </small>
      ) : null}
      {stream?.getAudioTracks().length ? (
        <div className="ds-audio-level">
          <span>{t('سطح صدا', 'Audio level')}</span>
          <div
            role="meter"
            aria-label={t('سطح صدا', 'Audio level')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(level * 100)}
          >
            <div style={{ width: `${level * 100}%` }} />
          </div>
          <output dir="ltr">
            {level === 0 ? '−∞' : (20 * Math.log10(level)).toFixed(1)} dBFS
          </output>
        </div>
      ) : null}
      <div className="queue-toolbar">
        <Button
          type="button"
          disabled={locked || !!stream}
          onClick={() => void open()}
        >
          {t('اتصال دستگاه', 'Connect device')}
        </Button>
        <Button
          type="button"
          disabled={locked || !stream}
          onClick={() => void start()}
        >
          {t('شروع ضبط', 'Record')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={disabled || (phase !== 'recording' && phase !== 'paused')}
          onClick={pauseResume}
        >
          {phase === 'paused' ? t('ادامه', 'Resume') : t('مکث', 'Pause')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={phase !== 'recording' && phase !== 'paused'}
          onClick={() => stop()}
        >
          {t('پایان ضبط', 'Stop')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={!stream || phase === 'saving'}
          onClick={() => stop(true)}
        >
          {t('لغو', 'Cancel')}
        </Button>
        <output dir="ltr">
          {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')} ·{' '}
          {new Intl.NumberFormat(locale).format(bytes)} B
        </output>
      </div>
      {phase === 'saving' && (
        <p role="status">
          {t('در حال نهایی‌سازی فایل…', 'Finalizing recording…')}
        </p>
      )}
      {error && (
        <p role="alert" className="tpl-error">
          {error}
        </p>
      )}
      {result && url && (
        <a href={url} download={result.name}>
          {t('دانلود فایل ضبط‌شده', 'Download recording')} · {result.name}
        </a>
      )}
    </section>
  );
}
