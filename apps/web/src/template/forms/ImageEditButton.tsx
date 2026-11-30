import { lazy, Suspense, useState } from 'react';
import { Crop } from 'lucide-react';
import { Button } from '../ui/Button';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '../ui/dialog';
import './image-editor.css';
import type { ImageEditorProps } from './ImageEditor';
const ImageEditor =
  import.meta.env.VITE_TEMPLATE_FULL_FEATURES === '1'
    ? /* @__PURE__ */ lazy(() => import('./ImageEditor'))
    : null;
export function ImageEditButton({
  file,
  locale = 'en',
  disabled,
  onApply,
  maxPixels,
}: ImageEditorProps & { disabled?: boolean }) {
  const [source, setSource] = useState<File | null>(null),
    t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  if (!ImageEditor) return null;
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled}
        aria-label={`${t('ویرایش تصویر', 'Edit image')} ${file.name}`}
        title={t('ویرایش تصویر', 'Edit image')}
        onClick={() => setSource(file)}
      >
        <Crop size={16} />
      </Button>
      <Dialog
        open={source !== null}
        onOpenChange={(open) => {
          if (!open) setSource(null);
        }}
      >
        <DialogContent className="tpl-select-dialog ds-image-editor-dialog">
          <DialogTitle>{t('ویرایش تصویر', 'Image editor')}</DialogTitle>
          <DialogDescription>
            {t(
              'برش، چرخش، تغییر اندازه و تولید فایل جدید',
              'Crop, rotate, resize and render a new file',
            )}
          </DialogDescription>
          {source && (
            <Suspense
              fallback={
                <p role="status">{t('در حال بارگذاری…', 'Loading…')}</p>
              }
            >
              <ImageEditor
                file={source}
                locale={locale}
                maxPixels={maxPixels}
                onApply={
                  onApply
                    ? async (next) => {
                        if (source !== file)
                          throw new Error(
                            t(
                              'فایل اصلی تغییر کرده است.',
                              'Original file has changed.',
                            ),
                          );
                        await onApply(next);
                        setSource(null);
                      }
                    : undefined
                }
              />
            </Suspense>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
