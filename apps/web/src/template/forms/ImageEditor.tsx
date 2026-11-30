import { useEffect, useRef, useState } from 'react';
import Cropper from 'react-easy-crop';
import {
  RotateCw,
  RotateCcw,
  Download,
  Check,
  Image as ImageIcon,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SelectField } from '../ui/SelectField';
import { Slider } from '../ui/slider';
import { Checkbox } from '../ui/checkbox';
import { detectFileType } from './file-queue-model';
import {
  defaultOutputPixels,
  fitImage,
  imageRenderPlan,
  rotatedSize,
  type ImageCrop,
  type ImageFormat,
  type ImageSize,
  type QuarterTurn,
} from './image-edit-model';
import { renderImageFile } from './image-render';

function useFileURL(file: File | null) {
  const [entry, setEntry] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => {
    if (!file) {
      setEntry(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setEntry({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return entry?.file === file ? (entry?.url ?? '') : '';
}
export type ImageEditorProps = {
  file: File;
  locale?: string;
  maxPixels?: number;
  onApply?: (file: File) => void | Promise<void>;
};
/** Mount with a stable file for the lifetime of an editing session. */
export default function ImageEditor({
  file,
  locale = 'en',
  maxPixels = defaultOutputPixels,
  onApply,
}: ImageEditorProps) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const url = useFileURL(file),
    [size, setSize] = useState<ImageSize | null>(null),
    [position, setPosition] = useState({ x: 0, y: 0 }),
    [zoom, setZoom] = useState(1),
    [rotation, setRotation] = useState<QuarterTurn>(0),
    [aspect, setAspect] = useState('original'),
    [area, setArea] = useState<ImageCrop | null>(null);
  const [width, setWidth] = useState<string | null>(null),
    [height, setHeight] = useState<string | null>(null),
    [locked, setLocked] = useState(true),
    [format, setFormat] = useState<ImageFormat>('image/png'),
    [quality, setQuality] = useState(90),
    [result, setResult] = useState<File | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [applying, setApplying] = useState(false),
    [interacting, setInteracting] = useState(false),
    [comparison, setComparison] = useState(false);
  const resultURL = useFileURL(result),
    request = useRef<AbortController | null>(null),
    alive = useRef(true),
    lastArea = useRef<ImageCrop | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      request.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!url) return;
    let active = true;
    setSize(null);
    setError('');
    void (async () => {
      const signature = await detectFileType(file);
      if (
        !['image/jpeg', 'image/png', 'image/webp'].includes(
          signature?.mime ?? '',
        )
      )
        throw new Error(
          t(
            'تنها تصویر PNG، JPEG و WebP پذیرفته می‌شود.',
            'Only PNG, JPEG and WebP images are supported.',
          ),
        );
      const image = new Image();
      image.src = url;
      await image.decode();
      if (active) {
        setSize({ width: image.naturalWidth, height: image.naturalHeight });
        setFormat(signature!.mime as ImageFormat);
      }
    })().catch((e) => {
      if (active) setError(String(e));
    });
    return () => {
      active = false;
    };
  }, [file, url]);
  const ratio = size
    ? aspect === 'original'
      ? rotatedSize(size, rotation).width / rotatedSize(size, rotation).height
      : Number(aspect)
    : 1;
  const output = {
    width: width === null ? (area?.width ?? 0) : Number(width),
    height: height === null ? (area?.height ?? 0) : Number(height),
  };
  let validation = '';
  if (size && area)
    try {
      imageRenderPlan(
        size,
        rotation,
        area,
        output,
        format,
        quality / 100,
        maxPixels,
      );
    } catch (e) {
      validation = String(e);
    }
  function changed() {
    setResult(null);
    setError('');
  }
  function rotate(delta: number) {
    changed();
    setPosition({ x: 0, y: 0 });
    setZoom(1);
    setWidth(null);
    setHeight(null);
    setRotation((v) => ((v + delta + 360) % 360) as QuarterTurn);
  }
  function resize(axis: 'width' | 'height', raw: string) {
    changed();
    const value = raw.replace(/[۰-۹٠-٩]/g, (c) =>
      String(c.charCodeAt(0) - (c.charCodeAt(0) >= 1776 ? 1776 : 1632)),
    );
    if (axis === 'width') setWidth(value);
    else setHeight(value);
    if (
      locked &&
      area &&
      /^\d+$/.test(value) &&
      Number.isSafeInteger(Number(value)) &&
      Number(value) > 0
    ) {
      const next = fitImage(area, axis, Number(value));
      if (axis === 'width') setHeight(String(next.height));
      else setWidth(String(next.width));
    }
  }
  async function generate() {
    if (!area || !size || validation || busy || interacting || applying) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const outputFile = await renderImageFile(
        file,
        url,
        {
          rotation,
          crop: area,
          output,
          format,
          quality: quality / 100,
          maxPixels,
        },
        controller.signal,
      );
      if (alive.current && !controller.signal.aborted) {
        if (lastArea.current !== area)
          throw new Error(
            t(
              'محدوده برش تغییر کرده است؛ دوباره خروجی بگیرید.',
              'Crop changed; render again.',
            ),
          );
        setResult(outputFile);
      }
    } catch (e) {
      if (alive.current && !controller.signal.aborted) setError(String(e));
    } finally {
      if (alive.current && request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  async function apply() {
    if (!result || !onApply || applying) return;
    setApplying(true);
    setError('');
    try {
      await onApply(result);
    } catch (e) {
      if (alive.current) setError(String(e));
    } finally {
      if (alive.current) setApplying(false);
    }
  }
  const disabled = busy || applying;
  return (
    <section className="ds-image-editor">
      <div className="tpl-row">
        <ImageIcon size={18} />
        <bdi>{file.name}</bdi>
        {size && (
          <small dir="ltr">
            {size.width} × {size.height} · {file.size.toLocaleString(locale)} B
          </small>
        )}
      </div>
      {size && url ? (
        <>
          <div className="ds-image-crop-stage" dir="ltr" aria-busy={disabled}>
            <div className="ds-image-crop-inner" inert={disabled}>
              <Cropper
                image={url}
                crop={position}
                zoom={zoom}
                rotation={rotation}
                aspect={ratio}
                minZoom={1}
                maxZoom={5}
                restrictPosition
                roundCropAreaPixels
                onCropChange={(p) => {
                  setPosition(p);
                  setResult(null);
                }}
                onZoomChange={(v) => {
                  setZoom(v);
                  setResult(null);
                }}
                onCropAreaChange={(_, pixels) => {
                  const old = lastArea.current;
                  if (
                    !old ||
                    old.x !== pixels.x ||
                    old.y !== pixels.y ||
                    old.width !== pixels.width ||
                    old.height !== pixels.height
                  ) {
                    lastArea.current = pixels;
                    setArea(pixels);
                    setResult(null);
                  }
                }}
                onInteractionStart={() => setInteracting(true)}
                onInteractionEnd={() => setInteracting(false)}
                zoomWithScroll={!disabled}
                onTouchRequest={() => !disabled}
                onWheelRequest={() => !disabled}
                cropperProps={{
                  'aria-label': t('محدوده برش تصویر', 'Image crop region'),
                  tabIndex: disabled ? -1 : 0,
                }}
              />
            </div>
            {disabled && <div className="ds-image-busy-shield" />}
          </div>
          <div className="tpl-row">
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={disabled}
              aria-label={t('چرخش چپ', 'Rotate left')}
              onClick={() => rotate(-90)}
            >
              <RotateCcw />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              disabled={disabled}
              aria-label={t('چرخش راست', 'Rotate right')}
              onClick={() => rotate(90)}
            >
              <RotateCw />
            </Button>
            <SelectField
              label={t('نسبت تصویر', 'Aspect ratio')}
              value={aspect}
              disabled={disabled}
              options={[
                { value: 'original', label: t('نسبت اصلی', 'Original aspect') },
                { value: '1', label: '1:1' },
                { value: String(4 / 3), label: '4:3' },
                { value: String(16 / 9), label: '16:9' },
                { value: String(9 / 16), label: '9:16' },
                { value: '1.5', label: '3:2' },
              ]}
              onChange={(v) => {
                changed();
                setAspect(v);
                setWidth(null);
                setHeight(null);
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={disabled}
              onClick={() => {
                changed();
                setPosition({ x: 0, y: 0 });
                setZoom(1);
                setRotation(0);
                setAspect('original');
                setWidth(null);
                setHeight(null);
              }}
            >
              {t('بازنشانی', 'Reset')}
            </Button>
          </div>
          <label className="ds-image-slider">
            {t('بزرگ‌نمایی', 'Zoom')} · {zoom.toFixed(2)}×
            <Slider
              aria-label={t('بزرگ‌نمایی', 'Zoom')}
              min={1}
              max={5}
              step={0.05}
              value={zoom}
              disabled={disabled}
              onChange={(e) => {
                changed();
                setZoom(Number(e.target.value));
              }}
            />
          </label>
          <div className="tpl-two">
            <label>
              {t('عرض خروجی (px)', 'Output width (px)')}
              <Input
                dir="ltr"
                inputMode="numeric"
                value={width ?? String(area?.width ?? '')}
                onChange={(e) => resize('width', e.target.value)}
                disabled={disabled}
              />
            </label>
            <label>
              {t('ارتفاع خروجی (px)', 'Output height (px)')}
              <Input
                dir="ltr"
                inputMode="numeric"
                value={height ?? String(area?.height ?? '')}
                onChange={(e) => resize('height', e.target.value)}
                disabled={disabled}
              />
            </label>
          </div>
          <label className="tpl-row">
            <Checkbox
              checked={locked}
              disabled={disabled}
              onCheckedChange={(v) => {
                changed();
                setLocked(v === true);
                setWidth(null);
                setHeight(null);
              }}
            />
            {t(
              'حفظ نسبت برش هنگام تغییر اندازه',
              'Keep crop aspect when resizing',
            )}
          </label>
          <SelectField
            label={t('فرمت خروجی', 'Output format')}
            value={format}
            disabled={disabled}
            options={[
              { value: 'image/png', label: 'PNG' },
              { value: 'image/jpeg', label: 'JPEG' },
              { value: 'image/webp', label: 'WebP' },
            ]}
            onChange={(v) => {
              changed();
              setFormat(v as ImageFormat);
            }}
          />
          {format !== 'image/png' && (
            <label className="ds-image-slider">
              {t('کیفیت', 'Quality')} · {quality}%
              <Slider
                aria-label={t('کیفیت', 'Quality')}
                min={1}
                max={100}
                value={quality}
                disabled={disabled}
                onChange={(e) => {
                  changed();
                  setQuality(Number(e.target.value));
                }}
              />
            </label>
          )}
          <small>
            {t(
              'خروجی یک تصویر ثابت جدید است؛ انیمیشن و فراداده اصلی حفظ نمی‌شوند. JPEG پس‌زمینه سفید دارد.',
              'Output is a new still image; animation and original metadata are not retained. JPEG uses a white background.',
            )}
          </small>
          {validation && (
            <p className="tpl-error" role="alert">
              {validation}
            </p>
          )}
          <div className="tpl-row">
            <Button
              type="button"
              disabled={disabled || interacting || !area || !!validation}
              onClick={() => void generate()}
            >
              {busy
                ? t('در حال تولید…', 'Rendering…')
                : t('تولید پیش‌نمایش', 'Render preview')}
            </Button>
            {busy && (
              <Button
                type="button"
                variant="outline"
                onClick={() => request.current?.abort()}
              >
                {t('لغو', 'Cancel')}
              </Button>
            )}
          </div>
        </>
      ) : (
        !error && (
          <p role="status">{t('در حال خواندن تصویر…', 'Decoding image…')}</p>
        )
      )}
      {result && resultURL && (
        <div className="tpl-stack">
          <div className="tpl-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => setComparison((v) => !v)}
              aria-pressed={comparison}
            >
              {t('مقایسه با اصل', 'Compare original')}
            </Button>
            <Button type="button" variant="outline" asChild>
              <a href={resultURL} download={result.name}>
                <Download size={16} />
                {t('دانلود', 'Download')}
              </a>
            </Button>
            {onApply && (
              <Button
                type="button"
                disabled={applying}
                onClick={() => void apply()}
              >
                <Check size={16} />
                {t('جایگزینی فایل فرم', 'Replace form file')}
              </Button>
            )}
          </div>
          <div className="ds-image-comparison" data-compare={comparison}>
            {comparison && (
              <figure>
                <img src={url} alt={t('تصویر اصلی', 'Original image')} />
                <figcaption>{t('اصل', 'Original')}</figcaption>
              </figure>
            )}
            <figure>
              <img
                src={resultURL}
                alt={t('تصویر پردازش‌شده', 'Processed image')}
              />
              <figcaption>{result.size.toLocaleString(locale)} B</figcaption>
            </figure>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="tpl-error">
          {error}
        </p>
      )}
    </section>
  );
}
