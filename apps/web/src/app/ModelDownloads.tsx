import { evictIdleModel } from '@/vision/detector-cache';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Check, Download, RefreshCw, Trash2, X } from 'lucide-react';
import { Button } from '@/template/ui/Button';
import { ProgressBar } from '@/template/ui/progress';
import { useConfirm } from '@/template/ui/ConfirmProvider';
import {
  models,
  modelAssets,
  type ModelSpec,
} from '@/vision/model-registry.mjs';
import {
  photoModels,
  removablePhotoPaths,
  type PhotoModelSpec,
} from '@/vision/photo-models.mjs';
import {
  available,
  cachedPaths,
  downloadModel,
  downloadAssets,
  loadInventory,
  MODEL_CACHE,
  removeModel,
  removeAssets,
  requiredPaths,
  photoAvailable,
  photoRequiredPaths,
  type Inventory,
} from '@/vision/offline-models';
import type { Language } from '@/vision/i18n';
import { preferencesCopy } from './preferences-copy';
import { desktopBuild, visionAssetRoot as root } from '@/lib/desktop';
const purposes: Record<
  ModelSpec['id'],
  'fast' | 'light' | 'balanced' | 'accurate' | 'heavy'
> = {
  lite0: 'light',
  lite2: 'accurate',
  'ssd-mobilenet-v2': 'fast',
  'yolox-nano': 'fast',
  'yolox-tiny': 'light',
  'yolox-s': 'balanced',
  'yolox-m': 'accurate',
  'yolox-l': 'heavy',
  'yolox-darknet': 'heavy',
  'yolox-x': 'heavy',
};
export default function ModelDownloads({ language }: { language: Language }) {
  const { t } = useTranslation(),
    copy = preferencesCopy(language),
    confirm = useConfirm();
  const [inventory, setInventory] = useState<Inventory | null>(null),
    [cached, setCached] = useState<Set<string>>(new Set()),
    [busy, setBusy] = useState<string | null>(null),
    [progress, setProgress] = useState({ done: 0, total: 0 }),
    [error, setError] = useState('');
  const active = useRef<AbortController | null>(null),
    alive = useRef(false);
  const size = (bytes: number) =>
    new Intl.NumberFormat(language, {
      style: 'unit',
      unit: 'megabyte',
      unitDisplay: 'short',
      maximumFractionDigits: 1,
    }).format(bytes / 1e6);
  async function refresh(signal: AbortSignal) {
    const data = await loadInventory(root(), signal),
      hits = desktopBuild
        ? new Set(Object.keys(data))
        : await cachedPaths(root(), data, await caches.open(MODEL_CACHE));
    if (!signal.aborted && alive.current) {
      setInventory(data);
      setCached(hits);
    }
  }
  function reload() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy('refresh');
    setError('');
    void refresh(controller.signal)
      .catch((e) => {
        if (!controller.signal.aborted && alive.current) setError(String(e));
      })
      .finally(() => {
        if (active.current === controller) {
          active.current = null;
          if (alive.current) setBusy(null);
        }
      });
  }
  useEffect(() => {
    alive.current = true;
    reload();
    return () => {
      alive.current = false;
      active.current?.abort();
      active.current = null;
    };
  }, []);
  async function change(model: ModelSpec | PhotoModelSpec, remove = false) {
    if (desktopBuild || active.current || !inventory) return;
    if (
      remove &&
      !(await confirm({
        title: copy.remove,
        description: model.label,
        confirmLabel: copy.remove,
        destructive: true,
      }))
    )
      return;
    if (active.current || !alive.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(model.id);
    setError('');
    setProgress({ done: 0, total: 0 });
    try {
      const cache = await caches.open(MODEL_CACHE);
      if (remove) {
        if ('family' in model) {
          evictIdleModel(model.id);
          await removeModel(root(), model, cache);
        } else await removeAssets(root(), removablePhotoPaths(model), cache);
      } else {
        try {
          await navigator.storage?.persist?.();
        } catch {}
        const report = (done: number, total: number) => {
          if (alive.current) setProgress({ done, total });
        };
        if ('family' in model)
          await downloadModel(
            root(),
            model,
            inventory,
            cache,
            controller.signal,
            report,
          );
        else {
          if (!photoAvailable(model, inventory))
            throw new Error(copy.unavailable);
          await downloadAssets(
            root(),
            photoRequiredPaths(model),
            inventory,
            cache,
            controller.signal,
            report,
          );
        }
      }
    } catch (e) {
      if (!controller.signal.aborted && alive.current) setError(String(e));
    } finally {
      try {
        const hits = await cachedPaths(
          root(),
          inventory,
          await caches.open(MODEL_CACHE),
        );
        if (alive.current) setCached(hits);
      } catch (e) {
        if (alive.current) setError(String(e));
      }
      if (active.current === controller) {
        active.current = null;
        if (alive.current) setBusy(null);
      }
    }
  }
  return (
    <div className="panel-card vision-model-downloads">
      <div className="vision-model-heading">
        <h3>
          <Box size={20} />
          {copy.models}
        </h3>
        <Button
          size="sm"
          variant="outline"
          disabled={!!busy}
          onClick={reload}
          aria-label={t('update')}
          title={t('update')}
        >
          <RefreshCw size={16} />
        </Button>
      </div>
      {inventory && (
        <p className="vision-model-storage">
          {copy.onDevice}:{' '}
          <bdi>
            {size(
              [...cached].reduce(
                (sum, path) => sum + (inventory[path]?.bytes ?? 0),
                0,
              ),
            )}
          </bdi>
        </p>
      )}
      {!inventory && !error && <p role="status">{t('loading')}</p>}
      {error && (
        <p role="alert" className="vision-error">
          {error}
        </p>
      )}
      <div className="vision-model-grid">
        {[...models, ...photoModels].map((model) => {
          const paths =
              'family' in model
                ? requiredPaths(model)
                : photoRequiredPaths(model),
            offered =
              !!inventory &&
              ('family' in model
                ? available(model, inventory)
                : photoAvailable(model, inventory)),
            complete = offered && paths.every((p) => cached.has(p)),
            weights = (
              'family' in model ? modelAssets(model) : model.assets
            ).map(([p]) => p),
            hasWeights = (
              'family' in model ? weights : removablePhotoPaths(model)
            ).some((p) => cached.has(p)),
            missing = inventory
              ? paths.reduce(
                  (n, p) =>
                    n + (cached.has(p) ? 0 : (inventory[p]?.bytes ?? 0)),
                  0,
                )
              : 0,
            total = inventory
              ? weights.reduce((n, p) => n + (inventory[p]?.bytes ?? 0), 0)
              : 0,
            working = busy === model.id;
          return (
            <article className="vision-model-card" key={model.id}>
              <div className="vision-model-heading">
                <strong dir="ltr">{model.label}</strong>
                {complete && <Check size={16} aria-label={copy.downloaded} />}
              </div>
              <div className="vision-model-purpose">
                {'family' in model
                  ? copy[purposes[model.id]]
                  : t(
                      {
                        classification: 'photoClassification',
                        faces: 'photoGroupConsent',
                        tiny: 'photoSemanticModel',
                        semantic: 'photoSemanticModel',
                        ocr: 'photoOcr',
                        caption: 'photoCaption',
                        ram: 'photoRam',
                      }[model.id],
                    )}
              </div>
              <div className="vision-model-meta">
                {'family' in model && (
                  <bdi>
                    {model.inputEdge} × {model.inputEdge}
                  </bdi>
                )}
                {'family' in model && model.family === 'yolox' && (
                  <bdi>mAP {model.map}%</bdi>
                )}
                {offered && <bdi>{size(total)}</bdi>}
              </div>
              <div className="vision-model-status" role="status">
                {!inventory
                  ? t('loading')
                  : !offered
                    ? copy.unavailable
                    : complete
                      ? desktopBuild
                        ? copy.installed
                        : copy.downloaded
                      : `${copy.download} · ${size(missing)}`}
              </div>
              {working && progress.total > 0 && (
                <>
                  <ProgressBar value={progress.done} max={progress.total} />
                  <small>
                    <bdi>
                      {size(progress.done)} / {size(progress.total)}
                    </bdi>
                  </small>
                </>
              )}
              <div className="vision-model-actions">
                {desktopBuild ? null : working ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => active.current?.abort()}
                  >
                    <X size={15} />
                    {t('cancel')}
                  </Button>
                ) : (
                  <>
                    {!complete && (
                      <Button
                        size="sm"
                        disabled={!offered || !!busy}
                        onClick={() => void change(model)}
                      >
                        <Download size={15} />
                        {copy.download}
                      </Button>
                    )}
                    {hasWeights && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!!busy}
                        onClick={() => void change(model, true)}
                      >
                        <Trash2 size={15} />
                        {copy.remove}
                      </Button>
                    )}
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
