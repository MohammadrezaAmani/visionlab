import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FolderOpen,
  ImagePlus,
  Download,
  Scan,
  LoaderCircle,
  ImageIcon,
  List,
  LayoutGrid,
  SlidersHorizontal,
  Library,
  Filter,
  Search,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from '@/template/ui/dialog';
import { Button } from '@/template/ui/Button';
import { FileInput } from '@/template/ui/file-input';
import { Input } from '@/template/ui/Input';
import { Checkbox } from '@/template/ui/checkbox';
import { SelectField } from '@/template/ui/SelectField';
import { VirtualList, StatusIndicator } from '@/template/ui/foundation';
import { VirtualGrid } from '@/template/ui/VirtualGrid';
import { ProgressBar } from '@/template/ui/progress';
import { Slider } from '@/template/ui/slider';
import { useConfirm } from '@/template/ui/ConfirmProvider';
import { saveLocalBlob, visionAssetRoot } from '@/lib/desktop';
import { loadInventory, photoAvailable } from './offline-models';
import { photoModel, ocrLanguages } from './photo-models.mjs';
import {
  kinds,
  semanticRank,
  semanticEngine,
  requiredSemanticModels,
  savedSemanticEngine,
  engineVersion,
  versionEngine,
  semanticVersion,
  correctPhotoKind,
  reviewedExamples,
  type PhotoProfile,
  type ImageKind,
  type SemanticEngine,
} from './photo-semantics';
import {
  models,
  installedModelIds,
  modelOptionLabel,
  type DetectorModel,
} from './model-registry.mjs';
import type { Backend } from './runtime';
import {
  selectPhotos,
  runPhotoCatalog,
  tagLabels,
  editPhotoTags,
  photoCSV,
  photoSidecars,
  type CompletePhoto,
  type PhotoEntry,
  type PhotoResult,
} from './photo-catalog';
import {
  createLibrary,
  photoDigest,
  duplicateGroups,
  reattachPhotos,
  pendingPhotos,
  planPhotoCopies,
  similarPhotoPaths,
  type PhotoLibrary,
  type PhotoSort,
} from './photo-library';
import {
  listPhotoLibraries,
  savePhotoLibrary,
  savePhotoResult,
  savePhotoResults,
  readPhotoLibrary,
  deletePhotoLibrary,
  type PhotoLibrarySummary,
} from './photo-library-store';
import {
  directoryExportAvailable,
  pickPhotoDestination,
  exportPhotoDirectory,
  exportPhotoZip,
} from './photo-copy';
import {
  emptyPhotoFilters,
  filterPhotoWorkspace,
  folderFacets,
  childFolders,
  photoMetadataFacets,
  tagFacets,
  normalizedTag,
  scopePhotos,
  selectVisible,
  bulkPhotoTags,
  type PhotoFilters,
  type PhotoScope,
} from './photo-workspace';
import type { PhotoOptions } from './photo-runtime';
import { ToolGuide, FooterLinks, AdSlot } from '@/seo/ToolExtras';
import { toolGuide } from '@/seo/guide';
import { rtl, type Locale } from '@/seo/content';
import './photo-organizer.css';
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
function PhotoPreview({
  entry,
  row,
}: {
  entry: PhotoEntry;
  row: CompletePhoto;
}) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = URL.createObjectURL(entry.file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [entry.file]);
  return (
    <div
      className="vision-photo-preview"
      style={{
        aspectRatio: `${row.width}/${row.height}`,
        width: `min(100%, calc(50dvh * ${row.width / row.height}))`,
      }}
    >
      {url && <img src={url} alt={entry.file.name} loading="lazy" />}
      {row.faces.length > 0 && (
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {row.faces.map((f) => (
            <g key={f.id}>
              <rect
                x={f.box.x * 1000}
                y={f.box.y * 1000}
                width={f.box.width * 1000}
                height={f.box.height * 1000}
                stroke="white"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
                fill="none"
              />
              <text
                x={f.box.x * 1000 + 4}
                y={Math.max(20, f.box.y * 1000 + 24)}
                fontSize="22"
                fill="white"
                stroke="black"
                strokeWidth=".8"
                paintOrder="stroke"
              >
                {f.id.slice(5)}
              </text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}
function PhotoThumbnail({
  entry,
  name,
}: {
  entry: PhotoEntry | undefined;
  name: string;
}) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    setUrl('');
    if (!entry) return;
    let canceled = false,
      objectURL = '';
    const file = entry.file;
    async function load() {
      let blob: Blob = file;
      let bitmap: ImageBitmap | undefined;
      try {
        bitmap = await createImageBitmap(file, {
          resizeWidth: 320,
          resizeQuality: 'low',
        });
        if (canceled) return;
        const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height)),
          canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          blob =
            (await new Promise<Blob | null>((resolve) =>
              canvas.toBlob(resolve, 'image/webp', 0.78),
            )) ?? file;
          canvas.width = canvas.height = 1;
        }
      } catch {
        /* unsupported decoder: use the browser's image loader */
      } finally {
        bitmap?.close();
      }
      if (canceled) return;
      objectURL = URL.createObjectURL(blob);
      setUrl(objectURL);
    }
    void load();
    return () => {
      canceled = true;
      if (objectURL) URL.revokeObjectURL(objectURL);
    };
  }, [entry]);
  return (
    <span className="vision-photo-thumb">
      {url ? (
        <img src={url} alt={name} loading="lazy" decoding="async" />
      ) : (
        <ImageIcon size={26} aria-hidden="true" />
      )}
    </span>
  );
}
export default function PhotoOrganizer({ locale }: { locale: Locale }) {
  const { t } = useTranslation(),
    confirm = useConfirm(),
    folder = useRef<HTMLInputElement>(null),
    files = useRef<HTMLInputElement>(null),
    active = useRef<AbortController | null>(null),
    alive = useRef(false),
    [entries, setEntries] = useState<PhotoEntry[]>([]),
    [rows, setRows] = useState<PhotoResult[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [inventoryReady, setInventoryReady] = useState(false),
    [installed, setInstalled] = useState<DetectorModel[]>([]),
    [hasClassifier, setHasClassifier] = useState(false),
    [hasFaces, setHasFaces] = useState(false),
    [classification, setClassification] = useState(false),
    [faces, setFaces] = useState(false),
    [model, setModel] = useState<DetectorModel>('lite2'),
    [backend, setBackend] = useState<Backend>('auto'),
    [threshold, setThreshold] = useState(25),
    [classificationThreshold, setClassificationThreshold] = useState(15),
    [edge, setEdge] = useState('960'),
    [selection, setSelection] = useState(''),
    [edited, setEdited] = useState('');
  const [libraries, setLibraries] = useState<PhotoLibrarySummary[]>([]),
    [library, setLibrary] = useState<PhotoLibrary | null>(null),
    [notice, setNotice] = useState(''),
    [copyProgress, setCopyProgress] = useState<{
      done: number;
      total: number;
    } | null>(null),
    [sortBy, setSortBy] = useState<PhotoSort>('semantic');
  const [filters, setFilters] = useState<PhotoFilters>(emptyPhotoFilters),
    [marked, setMarked] = useState<Set<string>>(() => new Set()),
    [scope, setScope] = useState<PhotoScope>('filtered'),
    [view, setView] = useState<'grid' | 'list'>('grid'),
    [bulkText, setBulkText] = useState(''),
    [includeSidecars, setIncludeSidecars] = useState(true);
  function changeFilter<K extends keyof PhotoFilters>(
    key: K,
    value: PhotoFilters[K],
  ) {
    setFilters((old) => ({ ...old, [key]: value }));
  }
  const [profile, setProfile] = useState<PhotoProfile>('fast'),
    [hasSemantic, setHasSemantic] = useState(false),
    [hasTiny, setHasTiny] = useState(false),
    [hasOCR, setHasOCR] = useState(false),
    [hasCaption, setHasCaption] = useState(false),
    [hasRam, setHasRam] = useState(false),
    [ram, setRam] = useState(false),
    [ocrLangs, setOCRLangs] = useState<string[]>(() =>
      locale === 'fa'
        ? ['eng', 'fas']
        : locale === 'ar'
          ? ['eng', 'ara']
          : ['eng'],
    ),
    [semanticQuery, setSemanticQuery] = useState(''),
    [queryVector, setQueryVector] = useState<{
      vector: number[];
      version: string;
    } | null>(null),
    [semanticThreshold, setSemanticThreshold] = useState(10);
  const [modal, setModal] = useState<
    'library' | 'settings' | 'filters' | 'export' | 'inspector' | 'bulk' | null
  >(null);
  const semanticRows = useMemo(
    () =>
      rows.filter(
        (r): r is CompletePhoto =>
          r.status === 'complete' &&
          !!r.semantic &&
          !!versionEngine(r.semantic.version),
      ),
    [rows],
  );
  const searchVersion = semanticRows[0]?.semantic?.version;
  const canSemanticSearch =
    !!searchVersion &&
    (versionEngine(searchVersion) === 'tiny' ? hasTiny : hasSemantic);
  const rank = useMemo(
    () =>
      queryVector
        ? new Map(
            semanticRank(
              semanticRows,
              queryVector.vector,
              queryVector.version,
            ).map((r) => [r.path, r.score]),
          )
        : null,
    [queryVector, semanticRows],
  );
  function profileReady(
    p: PhotoProfile,
    withRam: boolean,
    engine = semanticEngine(p),
  ) {
    const available = {
      tiny: hasTiny,
      semantic: hasSemantic,
      ocr: hasOCR,
      caption: hasCaption,
      ram: hasRam,
      classification: hasClassifier,
      faces: hasFaces,
    };
    return requiredSemanticModels(p, withRam, engine).every(
      (id) => available[id],
    );
  }
  function savedEngine(settings: PhotoLibrary['settings']): SemanticEngine {
    return savedSemanticEngine(settings.semanticEngine);
  }

  const attachNext = useRef(false);
  const supportsFolder =
    typeof document !== 'undefined' &&
    'webkitdirectory' in document.createElement('input');
  useEffect(() => {
    folder.current?.setAttribute('webkitdirectory', '');
  }, []);
  useEffect(() => {
    let current = true;
    void listPhotoLibraries()
      .then((data) => {
        if (current) setLibraries(data);
      })
      .catch((e) => {
        if (current) setError(message(e));
      });
    return () => {
      current = false;
    };
  }, []);
  useEffect(() => {
    alive.current = true;
    const controller = new AbortController();
    void loadInventory(visionAssetRoot(), controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        const ids = installedModelIds(data);
        setInstalled(ids);
        if (!ids.includes('lite2') && ids[0]) setModel(ids[0]);
        const c = photoAvailable(photoModel('classification'), data);
        setHasClassifier(c);
        setClassification(c);
        setHasFaces(photoAvailable(photoModel('faces'), data));
        setHasSemantic(photoAvailable(photoModel('semantic'), data));
        setHasTiny(photoAvailable(photoModel('tiny'), data));
        setHasOCR(photoAvailable(photoModel('ocr'), data));
        setHasCaption(photoAvailable(photoModel('caption'), data));
        setHasRam(photoAvailable(photoModel('ram'), data));
        setInventoryReady(true);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(message(e));
      });
    return () => {
      alive.current = false;
      controller.abort();
      active.current?.abort();
    };
  }, []);
  const entryByPath = useMemo(
    () => new Map(entries.map((entry) => [entry.path, entry])),
    [entries],
  );
  const tags = useMemo(() => tagFacets(rows), [rows]);
  const metadataFacets = useMemo(() => photoMetadataFacets(rows), [rows]);
  const folders = useMemo(
    () => folderFacets(library?.sources ?? entries),
    [library, entries],
  );
  const children = useMemo(
    () => childFolders(folders, filters.folder),
    [folders, filters.folder],
  );
  const linkedPaths = useMemo(() => new Set(entryByPath.keys()), [entryByPath]);
  const groups = useMemo(
    () =>
      [
        ...new Set(
          rows.flatMap((r) =>
            r.status === 'complete'
              ? r.faces.flatMap((f) => (f.group ? [f.group] : []))
              : [],
          ),
        ),
      ].sort((a, b) => Number(a.slice(6)) - Number(b.slice(6))),
    [rows],
  );
  const duplicates = useMemo(() => duplicateGroups(rows), [rows]);
  const duplicatePaths = useMemo(
    () => new Set(duplicates.flat()),
    [duplicates],
  );
  const similarPaths = useMemo(() => {
    const ref = rows.find((r) => r.path === filters.similarTo);
    return new Set(
      ref?.status === 'complete'
        ? [filters.similarTo, ...similarPhotoPaths(rows, ref)]
        : [],
    );
  }, [rows, filters.similarTo]);
  const filtered = useMemo(() => {
    const selected = filterPhotoWorkspace(
      rows,
      filters,
      linkedPaths,
      duplicatePaths,
      similarPaths,
    );
    return rank
      ? selected
          .filter((r) => (rank.get(r.path) ?? -2) >= semanticThreshold / 100)
          .sort((a, b) => rank.get(b.path)! - rank.get(a.path)!)
      : selected;
  }, [
    rows,
    filters,
    linkedPaths,
    duplicatePaths,
    similarPaths,
    rank,
    semanticThreshold,
  ]);
  const scoped = useMemo(
    () => scopePhotos(rows, filtered, marked, scope),
    [rows, filtered, marked, scope],
  );
  const markedComplete = useMemo(
    () =>
      rows.filter(
        (r): r is CompletePhoto =>
          marked.has(r.path) && r.status === 'complete',
      ),
    [rows, marked],
  );
  const plan = useMemo(
    () =>
      busy || modal !== 'export'
        ? null
        : planPhotoCopies(scoped, entries, sortBy),
    [busy, modal, scoped, entries, sortBy],
  );
  const exportBytes =
    plan?.items.reduce((n, item) => n + item.file.size, 0) ?? 0;
  const allVisibleMarked =
    filtered.length > 0 && filtered.every((r) => marked.has(r.path));
  const pending = useMemo(
    () => (library ? pendingPhotos(library, rows, entries) : []),
    [library, rows, entries],
  );
  const total = library?.sources.length ?? entries.length;
  const kindCounts = useMemo(() => {
    const counts = new Map<ImageKind, number>();
    for (const row of rows)
      if (row.status === 'complete' && row.semantic)
        counts.set(row.semantic.kind, (counts.get(row.semantic.kind) ?? 0) + 1);
    return counts;
  }, [rows]);
  const completeCount = rows.filter((r) => r.status === 'complete').length;
  const selected = rows.find((r) => r.path === selection),
    entry = entryByPath.get(selection);
  useEffect(() => {
    setEdited(
      selected?.status === 'complete'
        ? tagLabels(selected.tags).join(', ')
        : '',
    );
  }, [selected]);
  const failed = rows.filter((r) => r.status === 'failed').length;
  function resetFilters() {
    setModal(null);
    setSemanticQuery('');
    setQueryVector(null);
    setSelection('');
    setFilters(emptyPhotoFilters);
    setMarked(new Set());
    setScope('filtered');
    setBulkText('');
    setNotice('');
    setError('');
  }
  function startOperation() {
    if (active.current || !alive.current) return null;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError('');
    setNotice('');
    return controller;
  }
  function finishOperation(controller: AbortController) {
    if (active.current === controller) active.current = null;
    if (alive.current) setBusy(false);
  }
  async function refreshLibraries() {
    const next = await listPhotoLibraries();
    if (alive.current) setLibraries(next);
  }
  function pick(kind: 'folder' | 'files', attach = false) {
    attachNext.current = attach;
    (kind === 'folder' ? folder : files).current?.click();
  }
  async function choose(chosen: File[]) {
    const attach = attachNext.current;
    attachNext.current = false;
    if (active.current || !chosen.length) return;
    const next = selectPhotos(chosen);
    if (!next.length) {
      setError(t('invalidFile'));
      return;
    }
    if (attach && library) {
      const c = startOperation();
      if (!c) return;
      try {
        const result = await reattachPhotos(library, rows, next, c.signal);
        c.signal.throwIfAborted();
        if (alive.current) {
          setEntries((old) => [
            ...new Map(
              [...old, ...result.accepted].map((e) => [e.path, e]),
            ).values(),
          ]);
          setNotice(
            `${t('photoLinked')}: ${result.accepted.length} · ${t('photoUnmatched')}: ${result.rejected.length}`,
          );
        }
      } catch (e) {
        if (alive.current && !c.signal.aborted) setError(message(e));
      } finally {
        finishOperation(c);
      }
      return;
    }
    if (!alive.current || active.current) return;
    setLibrary(null);
    setEntries(next);
    setRows([]);
    resetFilters();
  }
  async function openSaved(id: string) {
    if (active.current) return;
    if (!id) {
      setLibrary(null);
      setEntries([]);
      setRows([]);
      resetFilters();
      return;
    }
    const c = startOperation();
    if (!c) return;
    try {
      const result = await readPhotoLibrary(id);
      c.signal.throwIfAborted();
      if (!alive.current) return;
      resetFilters();
      setLibrary(result.library);
      setRows(result.rows);
      setEntries([]);
      setSelection(result.rows[0]?.path ?? '');
      const settings = result.library.settings;
      setModel(settings.model as DetectorModel);
      setBackend(settings.backend);
      setThreshold(Math.round(settings.confidence * 100));
      setClassificationThreshold(
        Math.round(settings.classificationConfidence * 100),
      );
      setEdge(String(settings.edge));
      setClassification(settings.classification);
      setFaces(settings.faces);
      setProfile(settings.profile ?? 'legacy');
      setRam(settings.ram ?? false);
      setOCRLangs(settings.ocrLanguages ?? ['eng']);
    } catch (e) {
      if (alive.current && !c.signal.aborted) setError(message(e));
    } finally {
      finishOperation(c);
    }
  }
  async function removeSaved() {
    if (
      !library ||
      active.current ||
      !(await confirm({
        title: t('delete'),
        description: t('photoDeleteCatalog'),
        confirmLabel: t('delete'),
        destructive: true,
      }))
    )
      return;
    const c = startOperation();
    if (!c) return;
    try {
      await deletePhotoLibrary(library.id);
      if (alive.current) {
        setLibrary(null);
        setRows([]);
        setEntries([]);
        resetFilters();
        await refreshLibraries();
      }
    } catch (e) {
      if (alive.current) setError(message(e));
    } finally {
      finishOperation(c);
    }
  }
  async function run(resume = false) {
    if (active.current || !entries.length) return;
    if (
      !resume &&
      library &&
      rows.length &&
      !(await confirm({
        title: t('photoNewScan'),
        description: t('photoNewCatalog'),
        confirmLabel: t('run'),
      }))
    )
      return;
    if (active.current) return;
    const options: PhotoOptions =
      resume && library
        ? {
            ...library.settings,
            semanticEngine: savedEngine(library.settings),
            model: library.settings.model as DetectorModel,
          }
        : {
            model,
            backend,
            confidence: threshold / 100,
            classificationConfidence: classificationThreshold / 100,
            edge: Number(edge),
            classification:
              profile === 'legacy' && classification && hasClassifier,
            faces: faces && hasFaces,
            profile,
            semanticEngine: semanticEngine(profile),
            ocrLanguages: ocrLangs,
            ram: ram && profile !== 'legacy' && profile !== 'fast',
          };
    const selectedProfile = options.profile ?? 'legacy';
    if (
      !profileReady(selectedProfile, !!options.ram, options.semanticEngine) ||
      (selectedProfile !== 'fast' && !installed.includes(options.model)) ||
      (selectedProfile === 'legacy' &&
        options.classification &&
        !hasClassifier) ||
      (options.faces && !hasFaces)
    ) {
      setError(t('photoModelMissing'));
      return;
    }
    const work = resume ? pending : entries;
    if (!work.length || (resume && (!library || library.settings.faces)))
      return;
    const controller = startOperation();
    if (!controller) return;
    let analyzer:
      | Awaited<ReturnType<typeof import('./photo-runtime').openPhotoAnalyzer>>
      | undefined;
    try {
      let target = resume ? library : null;
      if (!target) {
        target = createLibrary(work, options);
        await savePhotoLibrary(target);
        controller.signal.throwIfAborted();
        if (alive.current) {
          setLibrary(target);
          setRows([]);
          resetFilters();
          await refreshLibraries();
        }
      }
      const saved = target;
      const runtime = await import('./photo-runtime');
      controller.signal.throwIfAborted();
      analyzer = await runtime.openPhotoAnalyzer(
        options,
        controller.signal,
        reviewedExamples(
          rows.filter((r): r is CompletePhoto => r.status === 'complete'),
          engineVersion(
            options.semanticEngine ?? semanticEngine(selectedProfile),
          ),
        ),
      );
      await runPhotoCatalog(
        work,
        controller.signal,
        async (entry) => {
          const sha256 = await photoDigest(entry.file, controller.signal);
          return { ...(await analyzer!.analyze(entry)), sha256 };
        },
        async (row) => {
          await savePhotoResult(saved, row);
          if (alive.current) {
            setRows((old) => [...old.filter((r) => r.path !== row.path), row]);
            setSelection((old) => old || row.path);
          }
        },
      );
    } catch (e) {
      if (alive.current && !controller.signal.aborted) setError(message(e));
    } finally {
      try {
        await analyzer?.close();
      } finally {
        finishOperation(controller);
      }
    }
  }
  async function searchSemantically() {
    if (
      !semanticQuery.trim() ||
      !semanticRows.length ||
      !canSemanticSearch ||
      !searchVersion ||
      active.current
    )
      return;
    const c = startOperation();
    if (!c) return;
    try {
      const { embedPhotoQuery } = await import('./photo-semantic-runtime');
      const vector = await embedPhotoQuery(
        semanticQuery,
        backend,
        c.signal,
        versionEngine(searchVersion),
      );
      c.signal.throwIfAborted();
      if (alive.current) setQueryVector({ vector, version: searchVersion });
    } catch (e) {
      if (alive.current && !c.signal.aborted) setError(message(e));
    } finally {
      finishOperation(c);
    }
  }
  async function persistEdit(row: CompletePhoto) {
    if (!library || active.current) return;
    const c = startOperation();
    if (!c) return;
    try {
      await savePhotoResult(library, row);
      if (alive.current)
        setRows((old) => old.map((r) => (r.path === row.path ? row : r)));
    } catch (e) {
      if (alive.current) setError(message(e));
    } finally {
      finishOperation(c);
    }
  }
  function changeTags() {
    if (!selected || selected.status !== 'complete' || busy) return;
    void persistEdit(editPhotoTags(selected, edited));
  }
  function changeGroup(id: string, value: string) {
    if (!selected || selected.status !== 'complete' || busy) return;
    const next =
      value === '__new__'
        ? `group-${groups.reduce((n, g) => Math.max(n, Number(g.slice(6)) || 0), 0) + 1}`
        : value || null;
    void persistEdit({
      ...selected,
      faces: selected.faces.map((f) =>
        f.id === id ? { ...f, group: next } : f,
      ),
    });
  }
  async function applyBulk(operation: 'add' | 'remove') {
    if (
      !library ||
      active.current ||
      !bulkText.trim() ||
      !markedComplete.length
    )
      return;
    const c = startOperation();
    if (!c) return;
    try {
      const changed = markedComplete.map((row) =>
        bulkPhotoTags(row, bulkText, operation),
      );
      await savePhotoResults(library, changed);
      if (alive.current) {
        const index = new Map(changed.map((r) => [r.path, r]));
        setRows((old) => old.map((r) => index.get(r.path) ?? r));
        setBulkText('');
        setNotice(`${t('annotationCorrected')}: ${changed.length}`);
      }
    } catch (e) {
      if (alive.current) setError(message(e));
    } finally {
      finishOperation(c);
    }
  }
  async function copySorted(zip = false) {
    if (
      active.current ||
      !plan?.items.length ||
      (!zip && !directoryExportAvailable())
    )
      return;
    const c = startOperation();
    if (!c) return;
    try {
      const destination = zip ? null : await pickPhotoDestination();
      c.signal.throwIfAborted();
      const plan = planPhotoCopies(scoped, entries, sortBy, includeSidecars);
      if (!plan.items.length) {
        setError(t('photoNoLinked'));
        return;
      }
      setCopyProgress({ done: 0, total: plan.items.length });
      const progress = (done: number) => {
        if (alive.current) setCopyProgress({ done, total: plan.items.length });
      };
      const result = destination
        ? await exportPhotoDirectory(
            destination,
            plan.items,
            c.signal,
            progress,
          )
        : await exportPhotoZip(plan.items, c.signal, progress);
      if ('blob' in result) {
        c.signal.throwIfAborted();
        if (!(await saveLocalBlob('visionlab-photos.zip', result.blob))) return;
      }
      if (alive.current)
        setNotice(
          `${'folder' in result ? result.folder : 'ZIP'} · ${t('photoCopied')}: ${result.completed.length} · ${t('photoUnmatched')}: ${plan.missing.length} · ${t('error')}: ${result.failed.length} · XMP: ${result.sidecarFailures.length} ${t('error')}`,
        );
    } catch (e) {
      if (
        alive.current &&
        !c.signal.aborted &&
        !(e instanceof DOMException && e.name === 'AbortError')
      )
        setError(message(e));
    } finally {
      if (alive.current) setCopyProgress(null);
      finishOperation(c);
    }
  }
  async function exportCatalog(kind: 'json' | 'csv' | 'xmp') {
    if (active.current || !scoped.length) return;
    const c = startOperation();
    if (!c) return;
    try {
      if (kind === 'xmp') {
        const { zipSync, strToU8 } = await import('fflate');
        const content = photoSidecars(scoped),
          bytes = zipSync(
            Object.fromEntries(
              Object.entries(content).map(([p, v]) => [p, strToU8(v)]),
            ),
          );
        await saveLocalBlob(
          'photo-tags.zip',
          new Blob([new Uint8Array(bytes)], { type: 'application/zip' }),
        );
      } else
        await saveLocalBlob(
          `photo-catalog.${kind}`,
          new Blob(
            [
              kind === 'csv'
                ? photoCSV(scoped)
                : JSON.stringify(
                    {
                      version: 1,
                      totalFiles: total,
                      processed: rows.length,
                      scope,
                      exported: scoped.length,
                      filters: scope === 'filtered' ? filters : undefined,
                      semanticSearch:
                        scope === 'filtered' && rank
                          ? {
                              query: semanticQuery,
                              minimumCosine: semanticThreshold / 100,
                            }
                          : undefined,
                      results: scoped,
                    },
                    null,
                    2,
                  ),
            ],
            {
              type:
                kind === 'csv' ? 'text/csv;charset=utf-8' : 'application/json',
            },
          ),
        );
    } catch (e) {
      if (alive.current) setError(message(e));
    } finally {
      finishOperation(c);
    }
  }
  function renderPhoto(r: PhotoResult) {
    return (
      <div
        className="vision-photo-card"
        data-view={view}
        data-selected={marked.has(r.path)}
      >
        <Button
          variant="ghost"
          type="button"
          className="vision-photo-card-open"
          aria-label={`${t('preview')} ${r.path}`}
          onClick={() => {
            setSelection(r.path);
            setModal('inspector');
          }}
        >
          {<PhotoThumbnail entry={entryByPath.get(r.path)} name={r.path} />}
          <strong dir="auto" title={r.path}>
            {r.path.split('/').at(-1)}
            {rank?.has(r.path) ? ` · ${rank.get(r.path)!.toFixed(3)}` : ''}
            {duplicatePaths.has(r.path) ? ` · ${t('photoDuplicate')}` : ''}
          </strong>
          <span dir="auto">
            {r.status === 'complete'
              ? tagLabels(r.tags).slice(0, 4).join(' · ') || '—'
              : `${t('error')} · ${r.error}`}
          </span>
        </Button>
        <label className="vision-photo-mark">
          <Checkbox
            aria-label={`${t('annotation_select')} ${r.path}`}
            checked={marked.has(r.path)}
            disabled={busy}
            onCheckedChange={(v) =>
              setMarked((old) => selectVisible(old, [r], v === true))
            }
          />
          <span>{t('annotation_select')}</span>
        </label>
      </div>
    );
  }
  return (
    <div className="vision-page vision-photo-page">
      <header className="vision-page-heading">
        <h1>{toolGuide(locale)['photo-organizer'].heading}</h1>
      </header>
      <div className="vision-photo-workspace">
        <div className="vision-photo-toolbar">
          <div className="vision-photo-library-name">
            <Library size={20} aria-hidden="true" />
            <div>
              <strong dir="auto">{library?.name ?? t('photoLibrary')}</strong>
              <small>
                {total.toLocaleString(locale)} · {t('image')}
              </small>
            </div>
          </div>
          <div className="vision-photo-toolbar-actions">
            <Button
              variant="outline"
              onClick={() => setModal('library')}
              disabled={busy}
            >
              <Library size={16} />
              {t('photoLibrary')}
            </Button>
            <Button
              variant="outline"
              onClick={() => setModal('settings')}
              disabled={busy}
            >
              <SlidersHorizontal size={16} />
              {t('settings')}
            </Button>
            <Button
              disabled={busy || !rows.length}
              onClick={() => setModal('export')}
            >
              <Download size={16} />
              {t('export')}
            </Button>
          </div>
        </div>
        <FileInput
          ref={folder}
          multiple
          disabled={busy}
          onChange={(e) => {
            void choose(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
        <FileInput
          ref={files}
          multiple
          accept="image/*"
          disabled={busy}
          onChange={(e) => {
            void choose(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
        {total > 0 && (
          <div className="vision-photo-sourcebar">
            <Button
              disabled={busy || !supportsFolder}
              onClick={() => pick('folder')}
            >
              <FolderOpen size={17} />
              {t('chooseFolder')}
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => pick('files')}
            >
              <ImagePlus size={17} />
              {t('chooseImages')}
            </Button>
            {library && entries.length < total && (
              <Button
                variant="outline"
                disabled={busy || !supportsFolder}
                onClick={() => pick('folder', true)}
              >
                {t('photoReconnectFolder')}
              </Button>
            )}
          </div>
        )}
        {(total > 0 || busy || !!error || !!notice) && (
          <div className="vision-photo-runbar">
            <span className="vision-photo-note">
              {t('photoProfile')}:{' '}
              <bdi>
                {profile === 'fast'
                  ? 'TinyCLIP · '
                  : profile === 'balanced'
                    ? 'TinyCLIP · '
                    : profile === 'deep'
                      ? 'SigLIP 2 · '
                      : ''}
              </bdi>
              {t(
                profile === 'fast'
                  ? 'photoFast'
                  : profile === 'balanced'
                    ? 'photoBalanced'
                    : profile === 'deep'
                      ? 'photoDeep'
                      : 'photoLegacy',
              )}
            </span>{' '}
            <div className="vision-actions">
              <Button
                disabled={
                  !inventoryReady ||
                  busy ||
                  !entries.length ||
                  !profileReady(profile, ram) ||
                  (profile !== 'fast' && !installed.includes(model))
                }
                onClick={() => void run()}
              >
                {busy ? (
                  <LoaderCircle className="animate-spin" size={16} />
                ) : (
                  <Scan size={16} />
                )}{' '}
                {t(busy ? 'analyzing' : library ? 'photoNewScan' : 'run')}
              </Button>
              {library && !library.settings.faces && pending.length > 0 && (
                <Button
                  variant="outline"
                  disabled={
                    busy ||
                    !inventoryReady ||
                    !profileReady(
                      library.settings.profile ?? 'legacy',
                      !!library.settings.ram,
                      savedEngine(library.settings),
                    ) ||
                    ((library.settings.profile ?? 'legacy') !== 'fast' &&
                      !installed.includes(
                        library.settings.model as DetectorModel,
                      )) ||
                    (library.settings.classification && !hasClassifier)
                  }
                  onClick={() => void run(true)}
                >
                  {t('photoResume')} ({pending.length})
                </Button>
              )}
              {busy && (
                <Button
                  variant="outline"
                  onClick={() => active.current?.abort()}
                >
                  {t('cancel')}
                </Button>
              )}
              <bdi role="status">
                {rows.length}/{total} · {failed} {t('error')}
              </bdi>
            </div>
            {total > 0 && <ProgressBar value={completeCount} max={total} />}
            {notice && (
              <p role="status" className="vision-photo-note" dir="auto">
                {notice}
              </p>
            )}
            {copyProgress && (
              <ProgressBar value={copyProgress.done} max={copyProgress.total} />
            )}{' '}
            {error && (
              <p role="alert" className="vision-error" dir="auto">
                {error}
              </p>
            )}
            {inventoryReady && !profileReady(profile, ram) && (
              <p role="status" className="vision-photo-note">
                {t('photoModelMissing')}
              </p>
            )}
          </div>
        )}
        {rows.length > 0 ? (
          <>
            <div className="vision-photo-searchbar">
              <div className="vision-photo-search">
                <Search size={18} aria-hidden="true" />
                <Input
                  value={filters.query}
                  onChange={(e) => changeFilter('query', e.target.value)}
                  placeholder={t('photoSearch')}
                  aria-label={t('photoSearch')}
                />
              </div>
              <Button variant="outline" onClick={() => setModal('filters')}>
                <Filter size={16} />
                {t('photoFiltered')}
              </Button>
              <div className="vision-photo-view-toggle">
                <Button
                  size="sm"
                  variant={view === 'grid' ? 'default' : 'ghost'}
                  aria-label={t('photoGallery')}
                  aria-pressed={view === 'grid'}
                  onClick={() => setView('grid')}
                >
                  <LayoutGrid size={16} />
                </Button>
                <Button
                  size="sm"
                  variant={view === 'list' ? 'default' : 'ghost'}
                  aria-label={t('photoList')}
                  aria-pressed={view === 'list'}
                  onClick={() => setView('list')}
                >
                  <List size={16} />
                </Button>
              </div>
            </div>
            {queryVector && (
              <div className="vision-photo-active-search">
                <Search size={15} />
                <span dir="auto">{semanticQuery}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setQueryVector(null);
                    setSemanticQuery('');
                  }}
                  aria-label={t('clear')}
                >
                  <X size={15} />
                </Button>
              </div>
            )}
            <div className="vision-photo-kinds">
              <Button
                size="sm"
                variant={!filters.kind ? 'default' : 'outline'}
                onClick={() => changeFilter('kind', undefined)}
              >
                {t('all')} · {rows.length}
              </Button>
              {kinds.map((kind) => {
                const count = kindCounts.get(kind) ?? 0;
                return count > 0 ? (
                  <Button
                    key={kind}
                    size="sm"
                    variant={filters.kind === kind ? 'default' : 'outline'}
                    onClick={() =>
                      changeFilter(
                        'kind',
                        filters.kind === kind ? undefined : kind,
                      )
                    }
                  >
                    {t('photoKind_' + kind)} · {count}
                  </Button>
                ) : null;
              })}
            </div>
            <div className="vision-actions">
              <FolderOpen size={16} aria-hidden="true" />
              <Button
                size="sm"
                variant="ghost"
                onClick={() => changeFilter('folder', '')}
              >
                {t('all')}
              </Button>
              {filters.folder
                .split('/')
                .filter(Boolean)
                .map((part, index, parts) => (
                  <Button
                    key={parts.slice(0, index + 1).join('/')}
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      changeFilter(
                        'folder',
                        parts.slice(0, index + 1).join('/'),
                      )
                    }
                  >
                    {part}
                  </Button>
                ))}
              {filters.tags.map((tag) => (
                <Button
                  key={tag}
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    changeFilter(
                      'tags',
                      filters.tags.filter((v) => v !== tag),
                    )
                  }
                >
                  {tag} ×
                </Button>
              ))}
              <label className="vision-check">
                <Checkbox
                  checked={filters.duplicatesOnly}
                  onCheckedChange={(v) =>
                    changeFilter('duplicatesOnly', v === true)
                  }
                />
                {t('photoDuplicates')} ({duplicatePaths.size})
              </label>
              {filters.similarTo && (
                <Button
                  variant="outline"
                  onClick={() => changeFilter('similarTo', '')}
                >
                  {t('photoSimilar')} · {t('clear')}
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => {
                  setFilters(emptyPhotoFilters);
                  setSemanticQuery('');
                  setQueryVector(null);
                }}
              >
                {t('clear')}
              </Button>
            </div>
            {children.length > 0 && (
              <div className="vision-photo-folder-browser">
                <VirtualGrid
                  items={children}
                  getKey={(f) => f.path}
                  label={t('photoOriginalFolders')}
                  minCardWidth={160}
                  height={180}
                  estimateHeight={44}
                  gap={6}
                  renderItem={(f) => (
                    <Button
                      variant="outline"
                      className="vision-photo-folder"
                      onClick={() => changeFilter('folder', f.path)}
                      title={f.path}
                    >
                      <FolderOpen size={16} />
                      <span dir="auto">{f.path.split('/').at(-1)}</span>
                      <bdi>{f.count}</bdi>
                    </Button>
                  )}
                />
              </div>
            )}
            <div className="vision-photo-selection">
              <label className="vision-check">
                <Checkbox
                  checked={
                    allVisibleMarked
                      ? true
                      : filtered.some((r) => marked.has(r.path))
                        ? 'indeterminate'
                        : false
                  }
                  disabled={busy || !filtered.length}
                  onCheckedChange={(v) =>
                    setMarked((old) => selectVisible(old, filtered, v === true))
                  }
                />
                {t('photoSelectVisible')}
              </label>
              <bdi>
                {marked.size} / {rows.length}
              </bdi>
              <Button
                size="sm"
                variant="outline"
                disabled={busy || !marked.size}
                onClick={() => setMarked(new Set())}
              >
                {t('clear')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy || !markedComplete.length}
                onClick={() => setModal('bulk')}
              >
                {t('labels')}
              </Button>
            </div>
            <div className="vision-photo-gallery">
              <div className="vision-photo-gallery-header">
                <strong>{t('photoGallery')}</strong>
                <bdi>
                  {filtered.length} / {rows.length}
                </bdi>
              </div>
              {filtered.length ? (
                view === 'grid' ? (
                  <VirtualGrid
                    items={filtered}
                    getKey={(r) => r.path}
                    label={t('results')}
                    minCardWidth={172}
                    estimateHeight={200}
                    height={640}
                    gap={10}
                    renderItem={renderPhoto}
                  />
                ) : (
                  <VirtualList
                    items={filtered}
                    getKey={(r) => r.path}
                    label={t('results')}
                    height={640}
                    estimateSize={82}
                    renderItem={renderPhoto}
                  />
                )
              ) : (
                <div className="vision-photo-empty">
                  <ImageIcon size={34} />
                  <p>{t('none')}</p>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setFilters(emptyPhotoFilters);
                      setSemanticQuery('');
                      setQueryVector(null);
                    }}
                  >
                    {t('clear')}
                  </Button>
                </div>
              )}
            </div>
          </>
        ) : entries.length ? (
          <div className="vision-photo-gallery">
            <div className="vision-photo-gallery-header">
              <strong>{t('preview')}</strong>
              <bdi>{entries.length}</bdi>
            </div>
            <VirtualGrid
              items={entries}
              getKey={(e) => e.path}
              label={t('preview')}
              minCardWidth={172}
              estimateHeight={160}
              height={500}
              renderItem={(e) => (
                <div className="vision-photo-card">
                  <PhotoThumbnail entry={e} name={e.path} />
                  <span
                    className="vision-photo-filename"
                    dir="auto"
                    title={e.path}
                  >
                    {e.file.name}
                  </span>
                </div>
              )}
            />
          </div>
        ) : (
          <div className="vision-photo-empty">
            <div className="vision-photo-empty-icon">
              <ImageIcon size={36} />
            </div>
            <h2>{t('photoLibrary')}</h2>
            <p>{t('photoPrivacy')}</p>
            {inventoryReady && !profileReady(profile, ram) && (
              <p role="status">{t('photoModelMissing')}</p>
            )}
            <Button
              disabled={busy || !supportsFolder}
              onClick={() => pick('folder')}
            >
              <FolderOpen size={18} />
              {t('chooseFolder')}
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => pick('files')}
            >
              <ImagePlus size={16} />
              {t('chooseImages')}
            </Button>
            <Button variant="ghost" onClick={() => setModal('library')}>
              <Library size={16} />
              {t('photoLibrary')}
            </Button>
          </div>
        )}
      </div>
      <Dialog
        open={modal !== null}
        onOpenChange={(open) => {
          if (!open) setModal(null);
        }}
      >
        <DialogContent
          dir={rtl(locale) ? 'rtl' : 'ltr'}
          showCloseButton={false}
          className="vision-photo-dialog"
        >
          <div className="vision-photo-dialog-heading">
            <DialogTitle>
              {modal === 'library'
                ? t('photoLibrary')
                : modal === 'settings'
                  ? t('settings')
                  : modal === 'filters'
                    ? t('photoFiltered')
                    : modal === 'export'
                      ? t('export')
                      : modal === 'bulk'
                        ? t('labels')
                        : t('preview')}
            </DialogTitle>
            <DialogClose asChild>
              <Button size="sm" variant="ghost" aria-label={t('close')}>
                <X size={18} />
              </Button>
            </DialogClose>
          </div>
          <DialogDescription
            className="vision-photo-dialog-description"
            dir="auto"
          >
            {modal === 'inspector'
              ? selection
              : modal === 'export'
                ? t('photoExportScope')
                : modal === 'settings'
                  ? t('photoPrivacy')
                  : modal === 'library'
                    ? (library?.name ?? t('photoNewCatalog'))
                    : modal === 'bulk'
                      ? `${markedComplete.length} · ${t('image')}`
                      : t('photoSearch')}
          </DialogDescription>
          <div className="vision-photo-dialog-body">
            {busy && modal !== 'export' && (
              <div className="vision-photo-modal-status" role="status">
                <LoaderCircle className="animate-spin" size={16} />
                {t('loading')}
              </div>
            )}
            {error && modal !== 'export' && (
              <p className="vision-error" role="alert" dir="auto">
                {error}
              </p>
            )}
            {modal === 'library' && (
              <>
                <div className="vision-photo-fields">
                  <SelectField
                    label={t('photoLibrary')}
                    value={library?.id ?? ''}
                    onChange={(id) => void openSaved(id)}
                    disabled={busy}
                    options={[
                      { value: '', label: t('photoNewCatalog') },
                      ...libraries.map((l) => ({
                        value: l.id,
                        label: `${l.name} · ${new Date(l.created).toLocaleString()} (${l.count})`,
                      })),
                    ]}
                  />
                  {library && (
                    <div className="vision-actions">
                      <Button
                        variant="outline"
                        disabled={busy || !supportsFolder}
                        onClick={() => pick('folder', true)}
                      >
                        <FolderOpen size={16} />
                        {t('photoReconnectFolder')}
                      </Button>
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => pick('files', true)}
                      >
                        {t('photoReconnectFiles')}
                      </Button>
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => void removeSaved()}
                      >
                        {t('delete')}
                      </Button>
                      <bdi>
                        {t('photoLinked')}: {entries.length}/{total}
                      </bdi>
                    </div>
                  )}
                </div>
              </>
            )}
            {modal === 'settings' && (
              <>
                {' '}
                <div className="vision-photo-fields">
                  <SelectField
                    label={t('photoProfile')}
                    value={profile}
                    disabled={busy}
                    onChange={(v) => setProfile(v as PhotoProfile)}
                    options={[
                      { value: 'fast', label: t('photoFast') + ' · TinyCLIP' },
                      {
                        value: 'balanced',
                        label: t('photoBalanced') + ' · TinyCLIP + OCR',
                      },
                      {
                        value: 'deep',
                        label: t('photoDeep') + ' · SigLIP 2 / Florence-2',
                      },
                      { value: 'legacy', label: t('photoLegacy') },
                    ]}
                  />
                  {profile !== 'legacy' &&
                    !profileReady(profile, ram) &&
                    inventoryReady && (
                      <p role="status" className="vision-photo-note">
                        {t('photoModelMissing')}
                      </p>
                    )}
                  {profile !== 'legacy' && profile !== 'fast' && (
                    <>
                      {!hasOCR && (
                        <p className="vision-photo-note">
                          OCR · {t('labelReviewUnavailable')}
                        </p>
                      )}
                      <SelectField
                        label={t('photoOcrLanguages')}
                        value=""
                        onChange={(v) => {
                          if (v)
                            setOCRLangs((old) => [...new Set([...old, v])]);
                        }}
                        disabled={busy}
                        options={[
                          { value: '', label: t('annotation_add') },
                          ...ocrLanguages
                            .filter((v) => !ocrLangs.includes(v))
                            .map((v) => ({ value: v, label: v })),
                        ]}
                      />
                      <div className="vision-actions">
                        {ocrLangs.map((lang) => (
                          <Button
                            key={lang}
                            size="sm"
                            variant="outline"
                            disabled={busy || ocrLangs.length === 1}
                            onClick={() =>
                              setOCRLangs((old) =>
                                old.filter((l) => l !== lang),
                              )
                            }
                          >
                            {lang} ×
                          </Button>
                        ))}
                      </div>
                      <label className="vision-check">
                        <Checkbox
                          checked={ram}
                          disabled={busy || !hasRam}
                          onCheckedChange={(v) => setRam(v === true)}
                        />
                        {t('photoRam')}{' '}
                        {!hasRam && (
                          <small>({t('labelReviewUnavailable')})</small>
                        )}
                      </label>
                    </>
                  )}
                  {profile !== 'fast' && (
                    <label>
                      {t('model')}
                      <SelectField
                        label={t('model')}
                        value={model}
                        onChange={(v) => setModel(v as DetectorModel)}
                        options={models
                          .filter((m) => installed.includes(m.id))
                          .map((m) => ({
                            value: m.id,
                            label: modelOptionLabel(m),
                          }))}
                        disabled={busy}
                      />
                    </label>
                  )}
                  <label>
                    {t('device')}
                    <SelectField
                      label={t('device')}
                      value={backend}
                      onChange={(v) => setBackend(v as Backend)}
                      disabled={busy}
                      options={[
                        { value: 'auto', label: t('auto') },
                        { value: 'CPU', label: 'CPU' },
                        { value: 'GPU', label: 'GPU' },
                      ]}
                    />
                  </label>
                  <label>
                    {t('resolution')}
                    <SelectField
                      label={t('resolution')}
                      value={edge}
                      onChange={setEdge}
                      disabled={busy}
                      options={['640', '960', '1280', '1920', '2560'].map(
                        (v) => ({ value: v, label: v + ' px' }),
                      )}
                    />
                  </label>
                  {profile !== 'fast' && (
                    <label>
                      {t('confidence')} <bdi>{threshold}%</bdi>
                      <Slider
                        min={5}
                        max={95}
                        step={1}
                        value={threshold}
                        onChange={(e) => setThreshold(Number(e.target.value))}
                        disabled={busy}
                        aria-label={t('confidence')}
                      />
                    </label>
                  )}
                </div>
                {profile === 'legacy' && (
                  <>
                    <label className="vision-check">
                      <Checkbox
                        checked={classification}
                        disabled={busy || !hasClassifier}
                        onCheckedChange={(v) => setClassification(v === true)}
                      />
                      {t('photoClassification')} · EfficientNet-Lite0{' '}
                      {!hasClassifier && inventoryReady && (
                        <small>({t('labelReviewUnavailable')})</small>
                      )}
                    </label>
                    {classification && (
                      <div className="vision-photo-fields">
                        <label>
                          {t('photoClassification')} · {t('confidence')}{' '}
                          <bdi>{classificationThreshold}%</bdi>
                          <Slider
                            min={5}
                            max={95}
                            step={1}
                            value={classificationThreshold}
                            disabled={busy}
                            onChange={(e) =>
                              setClassificationThreshold(Number(e.target.value))
                            }
                            aria-label={`${t('photoClassification')} · ${t('confidence')}`}
                          />
                        </label>
                      </div>
                    )}
                  </>
                )}
                <label className="vision-check">
                  <Checkbox
                    checked={faces}
                    disabled={busy || !hasFaces}
                    onCheckedChange={(v) => setFaces(v === true)}
                  />
                  {t('photoGroupConsent')}{' '}
                  {!hasFaces && inventoryReady && (
                    <small>({t('labelReviewUnavailable')})</small>
                  )}
                </label>
                <small className="vision-photo-note">{t('photoPrivacy')}</small>
              </>
            )}
            {modal === 'filters' && (
              <>
                {' '}
                <div className="vision-photo-fields">
                  <SelectField
                    label={t('photoImageKind')}
                    value={filters.kind ?? ''}
                    onChange={(v) =>
                      changeFilter(
                        'kind',
                        v ? (v as ImageKind | 'unclassified') : undefined,
                      )
                    }
                    options={[
                      {
                        value: '',
                        label: t('all') + ' · ' + t('photoImageKind'),
                      },
                      ...kinds.map((value) => ({
                        value,
                        label: t('photoKind_' + value),
                      })),
                      { value: 'unclassified', label: t('photoLegacy') },
                    ]}
                  />
                  <SelectField
                    label={t('chooseFolder')}
                    value={filters.folder}
                    onChange={(v) => changeFilter('folder', v)}
                    options={[
                      {
                        value: '',
                        label: t('all') + ' · ' + t('chooseFolder'),
                      },
                      ...folders.map((f) => ({
                        value: f.path,
                        label: `${f.path} (${f.count})`,
                      })),
                    ]}
                  />
                  <SelectField
                    label={t('labels')}
                    value=""
                    onChange={(v) => {
                      if (
                        v &&
                        !filters.tags.some(
                          (tag) => normalizedTag(tag) === normalizedTag(v),
                        )
                      )
                        changeFilter('tags', [...filters.tags, v]);
                    }}
                    options={[
                      {
                        value: '',
                        label: t('annotation_add') + ' · ' + t('labels'),
                      },
                      ...tags
                        .filter(
                          (f) =>
                            !filters.tags.some(
                              (tag) =>
                                normalizedTag(tag) === normalizedTag(f.label),
                            ),
                        )
                        .map((f) => ({
                          value: f.label,
                          label: `${f.label} (${f.count})`,
                        })),
                    ]}
                  />
                  <SelectField
                    label={t('photoTagMatch')}
                    value={filters.tagMode}
                    onChange={(v) =>
                      changeFilter('tagMode', v === 'any' ? 'any' : 'all')
                    }
                    options={[
                      { value: 'all', label: t('photoMatchAll') },
                      { value: 'any', label: t('photoMatchAny') },
                    ]}
                  />
                  <SelectField
                    label={t('photoGroups')}
                    value={filters.group}
                    onChange={(v) => changeFilter('group', v)}
                    options={[
                      { value: '', label: t('all') + ' · ' + t('photoGroups') },
                      ...groups.map((value) => ({
                        value,
                        label: `${t('photoGroups')} ${value.slice(6)}`,
                      })),
                    ]}
                  />
                  <SelectField
                    label={t('photoDate')}
                    value={filters.date}
                    onChange={(v) => changeFilter('date', v)}
                    options={[
                      { value: '', label: t('all') + ' · ' + t('photoDate') },
                      ...metadataFacets.dates.map((value) => ({
                        value,
                        label: value,
                      })),
                    ]}
                  />
                  <SelectField
                    label={t('photoCamera')}
                    value={filters.camera}
                    onChange={(v) => changeFilter('camera', v)}
                    options={[
                      { value: '', label: t('all') + ' · ' + t('photoCamera') },
                      ...metadataFacets.cameras.map((value) => ({
                        value,
                        label: value,
                      })),
                    ]}
                  />
                  <SelectField
                    label={t('batchStatus')}
                    value={filters.status}
                    onChange={(v) =>
                      changeFilter('status', v as PhotoFilters['status'])
                    }
                    options={[
                      {
                        value: 'all',
                        label: t('all') + ' · ' + t('batchStatus'),
                      },
                      { value: 'complete', label: t('ready') },
                      { value: 'failed', label: t('error') },
                      { value: 'untagged', label: t('photoUntagged') },
                    ]}
                  />
                  <SelectField
                    label={t('photoLinked')}
                    value={filters.linked}
                    onChange={(v) =>
                      changeFilter('linked', v as PhotoFilters['linked'])
                    }
                    options={[
                      {
                        value: 'all',
                        label: t('all') + ' · ' + t('photoLinked'),
                      },
                      { value: 'linked', label: t('photoLinked') },
                      { value: 'unlinked', label: t('photoUnlinked') },
                    ]}
                  />
                </div>{' '}
                {semanticRows.length > 0 && (
                  <div className="vision-photo-fields">
                    <Input
                      value={semanticQuery}
                      disabled={busy || !canSemanticSearch}
                      onChange={(e) => {
                        setSemanticQuery(e.target.value);
                        setQueryVector(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void searchSemantically();
                      }}
                      placeholder={t('photoSemanticSearch')}
                      aria-label={t('photoSemanticSearch')}
                    />
                    <Button
                      variant="outline"
                      disabled={
                        busy || !semanticQuery.trim() || !canSemanticSearch
                      }
                      onClick={() => void searchSemantically()}
                    >
                      {t('photoSemanticSearch')}
                    </Button>
                    {rank && (
                      <>
                        <label>
                          {t('photoSimilarity')}{' '}
                          <bdi>{(semanticThreshold / 100).toFixed(2)}</bdi>
                          <Slider
                            min={-100}
                            max={100}
                            step={1}
                            value={semanticThreshold}
                            onChange={(e) =>
                              setSemanticThreshold(Number(e.target.value))
                            }
                            aria-label={t('photoSimilarity')}
                          />
                        </label>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setQueryVector(null);
                            setSemanticQuery('');
                          }}
                        >
                          {t('clear')}
                        </Button>
                      </>
                    )}
                  </div>
                )}
                <Button
                  variant="outline"
                  onClick={() => {
                    setFilters(emptyPhotoFilters);
                    setSemanticQuery('');
                    setQueryVector(null);
                  }}
                >
                  {t('clear')}
                </Button>
                <Button onClick={() => setModal(null)}>
                  {t('results')} · {filtered.length}
                </Button>
              </>
            )}
            {modal === 'bulk' && (
              <div className="vision-photo-fields">
                <Input
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  disabled={busy || !markedComplete.length}
                  placeholder={t('labels')}
                  aria-label={t('labels')}
                />
                <Button
                  variant="outline"
                  disabled={busy || !markedComplete.length || !bulkText.trim()}
                  onClick={() => void applyBulk('add')}
                >
                  {t('annotation_add')} · {t('labels')}
                </Button>
                <Button
                  variant="outline"
                  disabled={busy || !markedComplete.length || !bulkText.trim()}
                  onClick={() => void applyBulk('remove')}
                >
                  {t('annotationDelete')} · {t('labels')}
                </Button>
              </div>
            )}
            {modal === 'inspector' && (
              <>
                <div className="vision-photo-inspector">
                  {selected?.status === 'complete' ? (
                    <>
                      {entry ? (
                        <PhotoPreview entry={entry} row={selected} />
                      ) : (
                        <p className="vision-photo-note">
                          {t('photoNoLinked')}
                        </p>
                      )}
                      <div className="vision-photo-meta">
                        <bdi>
                          {selected.width} × {selected.height}
                        </bdi>
                        <bdi>
                          {selected.backend} ·{' '}
                          {Math.round(selected.inferenceMs)} ms
                        </bdi>
                        <StatusIndicator state="success" label={t('ready')} />
                      </div>
                      {selected.metadata?.capturedAt && (
                        <div className="vision-photo-note">
                          {t('photoDate')}:{' '}
                          <bdi>
                            {selected.metadata.capturedAt.replace('T', ' ')}
                          </bdi>
                        </div>
                      )}
                      {(selected.metadata?.camera ||
                        selected.metadata?.make) && (
                        <div className="vision-photo-note">
                          {t('photoCamera')}:{' '}
                          <bdi>
                            {[selected.metadata.make, selected.metadata.camera]
                              .filter(Boolean)
                              .join(' ')}
                          </bdi>
                        </div>
                      )}
                      {selected.visualHash && (
                        <Button
                          variant="outline"
                          onClick={() => {
                            setFilters({
                              ...emptyPhotoFilters,
                              similarTo: selected.path,
                            });
                            setModal(null);
                          }}
                        >
                          {t('photoSimilar')}
                        </Button>
                      )}
                      {selected.semantic && (
                        <div className="vision-photo-semantic-details">
                          <SelectField
                            label={t('photoImageKind')}
                            value={selected.semantic.kind}
                            disabled={busy}
                            onChange={(v) =>
                              void persistEdit(
                                correctPhotoKind(selected, v as ImageKind),
                              )
                            }
                            options={kinds.map((value) => ({
                              value,
                              label: t('photoKind_' + value),
                            }))}
                          />
                          {selected.semantic.kindSource === 'review' && (
                            <small>{t('annotationManual')}</small>
                          )}
                          {selected.semantic.similarity !== null && (
                            <small>
                              {t('photoSimilarity')}:{' '}
                              <bdi>
                                {selected.semantic.similarity.toFixed(3)}
                              </bdi>
                            </small>
                          )}
                          {selected.semantic.caption && (
                            <>
                              <strong>{t('photoCaption')}</strong>
                              <p dir="auto">{selected.semantic.caption}</p>
                            </>
                          )}
                          {selected.semantic.ocr && (
                            <>
                              <strong>
                                {t('photoOcr')} ·{' '}
                                <bdi>
                                  {Math.round(selected.semantic.ocr.confidence)}
                                  %
                                </bdi>
                              </strong>
                              <pre dir="auto">{selected.semantic.ocr.text}</pre>
                            </>
                          )}
                          {selected.semantic.warnings.map((w, i) => (
                            <p className="vision-error" key={i} dir="auto">
                              {w}
                            </p>
                          ))}
                        </div>
                      )}
                      <div className="vision-photo-tag-list">
                        {selected.tags.map((tag, i) => (
                          <span
                            key={`${tag.source}-${i}`}
                            className="vision-photo-tag"
                            dir="auto"
                          >
                            {tag.label}
                            {tag.source === 'manual' && (
                              <small> · {t('annotationManual')}</small>
                            )}
                            {tag.score !== null && (
                              <small> {Math.round(tag.score * 100)}%</small>
                            )}
                            {tag.source !== 'manual' && (
                              <small>
                                {' '}
                                ·{' '}
                                {tag.source === 'semantic'
                                  ? selected.semantic?.version ===
                                    semanticVersion
                                    ? 'SigLIP 2'
                                    : 'TinyCLIP'
                                  : tag.source === 'ocr'
                                    ? 'OCR'
                                    : tag.source === 'ram'
                                      ? 'RAM++'
                                      : tag.source === 'classification'
                                        ? 'ImageNet'
                                        : t('model')}
                                {tag.similarity !== undefined
                                  ? ' ' + tag.similarity.toFixed(3)
                                  : ''}
                              </small>
                            )}
                          </span>
                        ))}
                      </div>
                      <label>
                        {t('labels')}
                        <Input
                          value={edited}
                          onChange={(e) => setEdited(e.target.value)}
                          disabled={busy}
                          aria-label={t('labels')}
                        />
                      </label>
                      <Button
                        variant="outline"
                        disabled={
                          busy || edited === tagLabels(selected.tags).join(', ')
                        }
                        onClick={changeTags}
                      >
                        {t('confirm')}
                      </Button>
                      {selected.faces.map((f) => (
                        <div key={f.id} className="vision-photo-face">
                          <bdi>
                            #{f.id.slice(5)} · {Math.round(f.score * 100)}%
                          </bdi>
                          <SelectField
                            label={`${t('photoGroups')} #${f.id.slice(5)}`}
                            disabled={busy}
                            value={f.group ?? ''}
                            onChange={(value) => changeGroup(f.id, value)}
                            options={[
                              { value: '', label: t('photoUnassigned') },
                              ...groups.map((value) => ({
                                value,
                                label: `${t('photoGroups')} ${value.slice(6)}`,
                              })),
                              { value: '__new__', label: t('photoNewGroup') },
                            ]}
                          />
                        </div>
                      ))}
                    </>
                  ) : selected?.status === 'failed' ? (
                    <p role="alert" className="vision-error">
                      {selected.error}
                    </p>
                  ) : null}
                </div>
              </>
            )}
            {modal === 'export' && (
              <>
                <div className="vision-photo-fields">
                  <SelectField
                    label={t('photoExportScope')}
                    value={scope}
                    onChange={(v) => setScope(v as PhotoScope)}
                    disabled={busy}
                    options={[
                      { value: 'all', label: `${t('all')} (${rows.length})` },
                      {
                        value: 'filtered',
                        label: `${t('photoFiltered')} (${filtered.length})`,
                      },
                      {
                        value: 'selected',
                        label: `${t('annotation_select')} (${marked.size})`,
                      },
                    ]}
                  />
                  <SelectField
                    label={t('photoSortBy')}
                    value={sortBy}
                    onChange={(v) => setSortBy(v as PhotoSort)}
                    disabled={busy}
                    options={[
                      {
                        value: 'semantic',
                        label: t('photoImageKind') + ' / ' + t('labels'),
                      },
                      { value: 'tag', label: t('photoPrimaryTag') },
                      { value: 'tag-all', label: t('photoAllTagFolders') },
                      { value: 'folder', label: t('photoOriginalFolders') },
                      { value: 'date', label: t('photoDate') },
                      { value: 'camera', label: t('photoCamera') },
                    ]}
                  />
                  <label className="vision-check">
                    <Checkbox
                      checked={includeSidecars}
                      disabled={busy}
                      onCheckedChange={(v) => setIncludeSidecars(v === true)}
                    />
                    XMP
                  </label>
                </div>
                <div className="vision-actions">
                  {(['json', 'csv', 'xmp'] as const).map((format) => (
                    <Button
                      key={format}
                      variant="outline"
                      disabled={
                        busy ||
                        !scoped.length ||
                        (format === 'xmp' &&
                          !scoped.some((r) => r.status === 'complete'))
                      }
                      onClick={() => void exportCatalog(format)}
                    >
                      <Download size={15} />
                      {format === 'xmp'
                        ? t('photoSidecars')
                        : format.toUpperCase()}
                    </Button>
                  ))}
                  {directoryExportAvailable() && (
                    <Button
                      variant="outline"
                      disabled={busy || !plan?.items.length}
                      onClick={() => void copySorted()}
                    >
                      <Download size={15} />
                      {t('photoCopySorted')}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    disabled={busy || !plan?.items.length}
                    onClick={() => void copySorted(true)}
                  >
                    <Download size={15} />
                    ZIP
                  </Button>
                </div>
                {copyProgress && (
                  <>
                    <ProgressBar
                      value={copyProgress.done}
                      max={copyProgress.total}
                    />
                    <Button
                      variant="outline"
                      onClick={() => active.current?.abort()}
                    >
                      {t('cancel')}
                    </Button>
                  </>
                )}{' '}
                {notice && (
                  <p role="status" className="vision-photo-note" dir="auto">
                    {notice}
                  </p>
                )}
                {error && (
                  <p role="alert" className="vision-error" dir="auto">
                    {error}
                  </p>
                )}
                {plan && (
                  <>
                    <p className="vision-photo-note" role="status">
                      {t('photoExportScope')}: {scoped.length} ·{' '}
                      {t('photoFilesToCopy')}: {plan.items.length} ·{' '}
                      {t('photoUnmatched')}: {plan.missing.length} ·{' '}
                      {new Intl.NumberFormat(locale, {
                        maximumFractionDigits: 1,
                      }).format(exportBytes / 1048576)}{' '}
                      MiB
                    </p>
                    {plan.items.length > 0 && (
                      <VirtualList
                        items={plan.items}
                        getKey={(i) => i.destination}
                        label={t('preview')}
                        height={200}
                        estimateSize={42}
                        renderItem={(i) => (
                          <div className="vision-photo-export-path" dir="auto">
                            {i.destination}
                            {includeSidecars ? ' + XMP' : ''}
                          </div>
                        )}
                      />
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <AdSlot placement="footer" locale={locale} />
      <ToolGuide locale={locale} page="photo-organizer" />
      <FooterLinks locale={locale} page="photo-organizer" />
    </div>
  );
}
