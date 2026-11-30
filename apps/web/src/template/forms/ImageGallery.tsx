import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { VirtualGrid } from '../ui/VirtualGrid';
import { detectFileType } from './file-queue-model';
import './image-editor.css';

function Thumbnail({ file, locale }: { file: File; locale: string }) {
  const [entry, setEntry] = useState<{
    file: File;
    url?: string;
    error?: boolean;
  } | null>(null);
  useEffect(() => {
    let active = true;
    let url: string | undefined;
    void (async () => {
      const signature = await detectFileType(file);
      if (!active) return;
      if (!signature?.mime.startsWith('image/')) {
        setEntry({ file, error: true });
        return;
      }
      url = URL.createObjectURL(file);
      setEntry({ file, url });
    })().catch(() => {
      if (active) setEntry({ file, error: true });
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);
  const current = entry?.file === file ? entry : null;
  return (
    <div className="ds-image-thumbnail">
      {current?.url ? (
        <img
          loading="lazy"
          decoding="async"
          alt={file.name}
          src={current.url}
          onError={() => setEntry({ file, error: true })}
        />
      ) : (
        <div role="status">
          <ImageIcon size={24} />
          <span>
            {current?.error
              ? locale.startsWith('fa')
                ? 'پیش‌نمایش در دسترس نیست'
                : 'Preview unavailable'
              : locale.startsWith('fa')
                ? 'در حال خواندن…'
                : 'Loading…'}
          </span>
        </div>
      )}
    </div>
  );
}
/** Uses the shared responsive virtual grid; source files remain controlled by the caller. */
export function ImageGallery({
  files,
  locale = 'en',
  renderActions,
}: {
  files: readonly File[];
  locale?: string;
  renderActions?: (file: File, index: number) => ReactNode;
}) {
  const items = useMemo(
    () =>
      files.map((file, index) => ({
        file,
        index,
        key: `${index}:${file.name}:${file.size}:${file.lastModified}`,
      })),
    [files],
  );
  if (!items.length) return null;
  return (
    <VirtualGrid
      items={items}
      getKey={(item) => item.key}
      label={locale.startsWith('fa') ? 'گالری تصاویر' : 'Image gallery'}
      minCardWidth={190}
      estimateHeight={230}
      renderItem={({ file, index }) => (
        <article className="ds-image-card">
          <Thumbnail file={file} locale={locale} />
          <div className="ds-image-card-caption">
            <bdi title={file.name}>{file.name}</bdi>
            <small>{file.size.toLocaleString(locale)} B</small>
          </div>
          {renderActions && (
            <div className="tpl-row">{renderActions(file, index)}</div>
          )}
        </article>
      )}
    />
  );
}
