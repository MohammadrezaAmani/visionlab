import './file-queue.css';
import { useEffect, useState, useRef, type SyntheticEvent } from 'react';
import { Button } from '../ui/Button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '../ui/dialog';
import { detectFileType, type DetectedFileType } from './file-queue-model';
import { Eye, Download, Play, Pause } from 'lucide-react';
const textLimit = 16 * 1024;
/** Untrusted HTML/SVG is never embedded. Text is rendered as React text, not HTML. */
export function FileInspector({
  file,
  locale = 'en',
}: {
  file: File;
  locale?: string;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const [open, setOpen] = useState(false),
    [url, setUrl] = useState(''),
    [signature, setSignature] = useState<DetectedFileType | undefined>(),
    [text, setText] = useState<string | undefined>(),
    [error, setError] = useState(''),
    [dimensions, setDimensions] = useState(''),
    [playing, setPlaying] = useState(false),
    [duration, setDuration] = useState<number | undefined>();
  const media = useRef<HTMLMediaElement | null>(null);
  const raster = signature?.mime.startsWith('image/') === true;
  const mediaType =
    signature?.mime === 'audio/wav' || signature?.mime === 'audio/mpeg'
      ? 'audio'
      : signature?.mime === 'application/mp4' ||
          signature?.mime === 'application/ogg' ||
          signature?.mime === 'application/webm'
        ? file.type.startsWith('audio/')
          ? 'audio'
          : 'video'
        : undefined;
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const next = URL.createObjectURL(file);
    setUrl(next);
    setSignature(undefined);
    setText(undefined);
    setError('');
    setDimensions('');
    setPlaying(false);
    setDuration(undefined);
    void (async () => {
      const sig = await detectFileType(file);
      if (cancelled) return;
      setSignature(sig);
      if (
        !sig &&
        (/^(text\/|application\/(json|xml|javascript))/.test(file.type) ||
          /\.(txt|csv|tsv|json|jsonl|md|log|xml|yaml|yml|html|css|js|py|svg)$/i.test(
            file.name,
          ))
      ) {
        const value = await file.slice(0, textLimit).text();
        if (!cancelled) setText(value);
      }
    })().catch((e) => {
      if (!cancelled) setError(String(e));
    });
    return () => {
      cancelled = true;
      URL.revokeObjectURL(next);
    };
  }, [file, open]);
  const mediaEvents = {
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onEnded: () => setPlaying(false),
    onLoadedMetadata: (e: SyntheticEvent<HTMLMediaElement>) => {
      if (Number.isFinite(e.currentTarget.duration))
        setDuration(e.currentTarget.duration);
    },
    onError: () =>
      setError(
        t(
          'مرورگر قادر به خواندن پیش‌نمایش نیست.',
          'Browser cannot decode this preview.',
        ),
      ),
  };
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`${t('اطلاعات و پیش‌نمایش', 'Inspect file')} ${file.name}`}
        onClick={() => setOpen(true)}
      >
        <Eye size={16} />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="tpl-select-dialog ds-file-inspector">
          <DialogTitle>{t('اطلاعات فایل', 'File information')}</DialogTitle>
          <DialogDescription>
            <bdi>{file.name}</bdi>
          </DialogDescription>
          <dl>
            {[
              [
                t('حجم', 'Size'),
                `${new Intl.NumberFormat(locale).format(file.size)} B`,
              ],
              [t('نوع اعلام‌شده', 'Reported MIME'), file.type || '—'],
              [
                t('امضای شناسایی‌شده', 'Detected signature'),
                signature?.signature ?? '—',
              ],
              [
                t('آخرین تغییر', 'Modified'),
                new Date(file.lastModified).toLocaleString(locale),
              ],
              [t('مسیر نسبی', 'Relative path'), file.webkitRelativePath || '—'],
              ...(dimensions
                ? [[t('ابعاد تصویر', 'Image dimensions'), dimensions]]
                : []),
              ...(duration !== undefined
                ? [
                    [
                      t('مدت (ثانیه)', 'Duration (seconds)'),
                      duration.toFixed(2),
                    ],
                  ]
                : []),
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <bdi>{value}</bdi>
                </dd>
              </div>
            ))}
          </dl>
          {raster && url && (
            <img
              src={url}
              alt={file.name}
              onLoad={(e) =>
                setDimensions(
                  `${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight}`,
                )
              }
              onError={mediaEvents.onError}
            />
          )}
          {mediaType && url && (
            <>
              {mediaType === 'audio' ? (
                <audio
                  ref={(node) => {
                    media.current = node;
                  }}
                  src={url}
                  preload="metadata"
                  {...mediaEvents}
                />
              ) : (
                <video
                  ref={(node) => {
                    media.current = node;
                  }}
                  src={url}
                  playsInline
                  preload="metadata"
                  {...mediaEvents}
                />
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (playing) media.current?.pause();
                  else
                    void media.current
                      ?.play()
                      .catch((e) => setError(String(e)));
                }}
              >
                {playing ? <Pause size={16} /> : <Play size={16} />}{' '}
                {playing ? t('مکث', 'Pause') : t('پخش', 'Play')}
              </Button>
            </>
          )}
          {text !== undefined && (
            <>
              <pre dir="auto">{text}</pre>
              {file.size > textLimit && (
                <small>
                  {t(
                    'فقط ابتدای فایل نمایش داده می‌شود.',
                    'Only the beginning of this file is shown.',
                  )}
                </small>
              )}
            </>
          )}
          {!raster && !mediaType && text === undefined && (
            <small>
              {t(
                'پیش‌نمایش مستقیم این نوع فایل ارائه نمی‌شود.',
                'Inline preview is not provided for this file type.',
              )}
            </small>
          )}
          {error && (
            <p role="alert" className="tpl-error">
              {error}
            </p>
          )}
          {url && (
            <a className="ds-file-download" href={url} download={file.name}>
              <Download size={16} />
              {t('دانلود اصل فایل', 'Download original')}
            </a>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
