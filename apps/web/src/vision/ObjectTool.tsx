import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Camera,
  ImagePlus,
  Scan,
  Play,
  Pause,
  Trash2,
  Download,
  Maximize,
  Minimize,
  Settings2,
  LoaderCircle,
  Video,
  FolderOpen,
  Image as ImageIcon,
} from 'lucide-react';
import { Button } from '@/template/ui/Button';
import { FileInput } from '@/template/ui/file-input';
import { Slider } from '@/template/ui/slider';
import { Checkbox } from '@/template/ui/checkbox';
import { SelectField } from '@/template/ui/SelectField';
import { SegmentedControl } from '@/template/ui/Content';
import { Panel, StatusIndicator } from '@/template/ui/foundation';
import {
  SpatialAnalytics,
  defaultSpatial,
  emptySpatial,
  drawSpatial,
  type SpatialConfig,
  type SpatialMode,
} from './spatial';
import {
  runImageBatch,
  summarizeImage,
  batchCSV,
  type BatchItem,
} from './image-batch';
import { takeDetector, parkDetector } from './detector-cache';
import {
  LocalDetector,
  installedDetectors,
  type Backend,
  type DetectorModel,
} from './runtime';
import {
  models,
  detectorSpec,
  modelOptionLabel,
  supportsTarget,
} from './model-registry.mjs';
import {
  visibleDetections,
  countClasses,
  fitDimensions,
  frameDelay,
  csv,
  cocoLabels,
  type FrameResult,
  type Detection,
} from './model';
import {
  detectTiles,
  restoreTileSize,
  tileInputSize,
  drawRecoveryInput,
  restoreRecoveryView,
} from './dense';
import {
  reviewLabelsByRegion,
  labelReviewSummary,
  modelOrder,
} from './counter-model-policy';
import { ObjectHistory, historyCSV, type TrackSummary } from './tracking';
import {
  appendHistory,
  newHistorySession,
  deleteHistory,
  readHistory,
  type HistorySession,
  type HistoryEvent,
} from './history-store';
import { Input } from '@/template/ui/Input';
import { useNavigate } from 'react-router-dom';
import { useConfirm } from '@/template/ui/ConfirmProvider';
import { route } from '@/seo/content';
import { validateVideoRange, type VideoCheckpoint } from './video-analysis';
import {
  annotationState,
  changeAnnotations,
  type AnnotationAction,
  type AnnotationState,
} from './annotations';
import type { EditMode } from './AnnotationEditor';
import type { DatasetFormat } from './annotation-export';
import { AdSlot, ToolGuide, FooterLinks } from '@/seo/ToolExtras';
import { toolGuide } from '@/seo/guide';
import type { Locale, Tool } from '@/seo/content';
import { desktopBuild, saveLocalBlob } from '@/lib/desktop';
import {
  cameraChoices,
  cameraConstraints,
  cameraSizes,
  cameraTrackLabel,
  waitForVideoFrame,
  scheduleVideoFrame,
  detectorFrameSize,
  projectLiveResult,
  type CameraSize,
} from './camera';
const AnnotationOverlay = lazy(() =>
  import('./AnnotationEditor').then((m) => ({ default: m.AnnotationOverlay })),
);
const AnnotationControls = lazy(() =>
  import('./AnnotationEditor').then((m) => ({ default: m.AnnotationControls })),
);
const ArchiveHistory = lazy(() => import('./ArchiveHistory'));
const HistoryTable = lazy(() => import('./HistoryTable'));
const SpatialPanel = lazy(() => import('./SpatialPanel'));
const BatchTable = lazy(() => import('./BatchTable'));
const ResultsTable = lazy(() => import('./ResultsTable'));
type Source = 'image' | 'video' | 'camera';
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const palette = ['#ffffff', '#dddddd', '#bcbcbc', '#999999', '#eeeeee'];
function color(label: string) {
  let n = 0;
  for (const c of label) n = (n * 31 + c.charCodeAt(0)) | 0;
  return palette[Math.abs(n) % palette.length]!;
}
function paint(
  ctx: CanvasRenderingContext2D,
  rows: Detection[],
  width: number,
  labels: boolean,
  counter: boolean,
  ordinal = false,
) {
  for (const [index, row] of rows.entries()) {
    const { x, y, width: w, height: h } = row.box,
      shade = color(row.label),
      stroke = Math.max(0.75, Math.min(width / 450, Math.min(w, h) / 10)),
      size = counter
        ? Math.max(7, Math.min(14, Math.round(Math.min(w, h) * 0.6)))
        : Math.max(10, Math.round(width / 75));
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = stroke * 2;
    ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = shade;
    ctx.lineWidth = stroke;
    ctx.strokeRect(x, y, w, h);
    if (labels) {
      const text = counter
        ? ordinal
          ? String(index + 1)
          : row.id
        : `#${row.id} ${row.label} ${row.origin ? '' : Math.round(row.score * 100) + '%'}`;
      ctx.font = `600 ${size}px sans-serif`;
      const tw = ctx.measureText(text).width + 4,
        top = Math.max(0, y - size - 4),
        left = Math.max(0, Math.min(x, width - tw));
      ctx.fillStyle = shade;
      ctx.fillRect(left, top, tw, size + 3);
      ctx.fillStyle = '#111111';
      ctx.fillText(text, left + 2, top + size);
    }
  }
}
export default function ObjectTool({
  mode,
  locale,
}: {
  mode: 'detection' | 'counter';
  locale: Locale;
}) {
  const page: Tool = mode === 'counter' ? 'object-counter' : 'object-detection';
  const { t } = useTranslation(),
    confirm = useConfirm(),
    navigate = useNavigate();
  const [source, setSource] = useState<Source>('image'),
    [name, setName] = useState(''),
    [loaded, setLoaded] = useState(false),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState<'idle' | 'loading' | 'ready'>('idle'),
    [error, setError] = useState(''),
    [running, setRunning] = useState(false),
    [framePending, setFramePending] = useState(false),
    [result, setResult] = useState<FrameResult | null>(null),
    [category, setCategory] = useState(''),
    [videoThreshold, setVideoThreshold] = useState(35),
    [imageThreshold, setImageThreshold] = useState(
      mode === 'counter' ? 25 : 35,
    ),
    [backend, setBackend] = useState<Backend>('auto'),
    [edge, setEdge] = useState('640'),
    [rate, setRate] = useState(desktopBuild ? '15' : '5'),
    [boxes, setBoxes] = useState(true),
    [labels, setLabels] = useState(true),
    [position, setPosition] = useState(0),
    [duration, setDuration] = useState(0),
    [drag, setDrag] = useState(false),
    [settingsOpen, setSettingsOpen] = useState(
      () => window.matchMedia('(min-width: 1024px)').matches,
    );
  const threshold = source === 'image' ? imageThreshold : videoThreshold,
    setThreshold = source === 'image' ? setImageThreshold : setVideoThreshold;
  const [cameraId, setCameraId] = useState(''),
    [cameraSize, setCameraSize] = useState<CameraSize>('1280x720'),
    [cameraFPS, setCameraFPS] = useState('30'),
    [cameras, setCameras] = useState<MediaDeviceInfo[]>([]),
    [captureInfo, setCaptureInfo] = useState('');
  const spatial = useRef(new SpatialAnalytics()),
    [spatialConfig, setSpatialConfig] = useState<SpatialConfig>(defaultSpatial),
    [spatialSnapshot, setSpatialSnapshot] = useState(emptySpatial);
  const batchAbort = useRef<AbortController | null>(null),
    [batch, setBatch] = useState<{
      total: number;
      rows: BatchItem[];
      running: boolean;
    } | null>(null);
  const videoFile = useRef<File | null>(null),
    completeAbort = useRef<AbortController | null>(null),
    completeCursor = useRef<{
      key: string;
      checkpoint: VideoCheckpoint;
    } | null>(null),
    [completeProgress, setCompleteProgress] = useState<VideoCheckpoint | null>(
      null,
    ),
    [completeStart, setCompleteStart] = useState('0'),
    [completeEnd, setCompleteEnd] = useState('');
  const cameraRequest = useRef<AbortController | null>(null),
    liveInput = useRef<HTMLCanvasElement | null>(null);
  const cameraOptions = useMemo(
    () => cameraChoices(cameras, t('camera')),
    [cameras, t],
  );
  const refreshCameras = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      setCameras(await navigator.mediaDevices.enumerateDevices());
    } catch {
      /* permission may not yet be granted */
    }
  }, []);
  useEffect(() => {
    if (source !== 'camera') return;
    void refreshCameras();
    const devices = navigator.mediaDevices;
    devices?.addEventListener?.('devicechange', refreshCameras);
    return () => devices?.removeEventListener?.('devicechange', refreshCameras);
  }, [source, refreshCameras]);
  const [target, setTarget] = useState(''),
    [reviewLabels, setReviewLabels] = useState(true),
    [scanRegions, setScanRegions] = useState(false);
  const referenceSession = useRef<LocalDetector | null>(null);
  const [modelChoice, setModelChoice] = useState<'auto' | DetectorModel>(
      'auto',
    ),
    [grid, setGrid] = useState(mode === 'counter' ? 'auto' : '3'),
    [tileProgress, setTileProgress] = useState<{
      done: number;
      total: number;
    } | null>(null);
  const [installed, setInstalled] = useState<DetectorModel[] | null>(null);
  useEffect(() => {
    if (!settingsOpen) return;
    const controller = new AbortController();
    void installedDetectors(controller.signal)
      .then((ids) => {
        if (!controller.signal.aborted) setInstalled(ids);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [settingsOpen]);
  const tileCanvas = useRef<HTMLCanvasElement | null>(null);
  const [saveHistory, setSaveHistory] = useState(() => {
      try {
        return localStorage.getItem('visionlab:save-history') !== 'false';
      } catch {
        return true;
      }
    }),
    [editState, setEditState] = useState<AnnotationState | null>(null),
    [editing, setEditing] = useState(false),
    [editMode, setEditMode] = useState<EditMode>('select'),
    [editSelection, setEditSelection] = useState<string[]>([]),
    [editLabel, setEditLabel] = useState('object'),
    [editMulti, setEditMulti] = useState(false),
    [datasetFormat, setDatasetFormat] = useState<DatasetFormat>('coco'),
    [copied, setCopied] = useState(false);
  const historyEngine = useRef(new ObjectHistory(2, () => false)),
    [history, setHistory] = useState<TrackSummary[]>([]),
    [view, setView] = useState('current'),
    [selectedTrack, setSelectedTrack] = useState('');
  const journal = useRef<{ session: HistorySession; seq: number } | null>(null),
    sourceName = useRef(''),
    journalQueue = useRef<Promise<void>>(Promise.resolve()),
    [storageError, setStorageError] = useState('');
  const stage = useRef<HTMLDivElement>(null),
    workCanvas = useRef<HTMLCanvasElement | null>(null);
  const fileInput = useRef<HTMLInputElement>(null),
    video = useRef<HTMLVideoElement>(null),
    snapshot = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null),
    image = useRef<ImageBitmap | HTMLImageElement | null>(null),
    session = useRef<LocalDetector | null>(null),
    epoch = useRef(0),
    url = useRef(''),
    stream = useRef<MediaStream | null>(null),
    active = useRef(false),
    cancelFrame = useRef<(() => void) | null>(null),
    loading = useRef(false),
    last = useRef(-1),
    frameVersion = useRef(0),
    inFlight = useRef(false),
    lastAnalyzed = useRef(-1);
  const effectiveRows = useMemo(
    () => editState?.present ?? result?.detections ?? [],
    [editState, result],
  );
  const visible = useMemo(
    () => visibleDetections(effectiveRows, threshold / 100, category),
    [effectiveRows, threshold, category],
  );
  const groups = useMemo(() => countClasses(visible), [visible]);
  useEffect(() => setCopied(false), [visible]);
  const choices = useMemo(
    () =>
      Array.from(
        new Set([
          ...cocoLabels,
          ...effectiveRows.map((d) => d.label),
          ...history.map((d) => d.label),
        ]),
      ).sort(),
    [effectiveRows, history],
  );
  const filteredHistory = useMemo(
    () =>
      history.filter(
        (d) =>
          (!category || d.label === category) &&
          (source !== 'image' ||
            d.origin !== undefined ||
            d.peakScore >= threshold / 100),
      ),
    [history, category, source, threshold],
  );
  const [observations, setObservations] = useState<
    import('./tracking').Observation[]
  >([]);
  const historyPaused = !running && !framePending;
  useEffect(() => {
    const controller = new AbortController(),
      id = journal.current?.session.id;
    setObservations([]);
    if (view === 'history' && selectedTrack && id) {
      void journalQueue.current
        .then(() =>
          readHistory(id, { track: selectedTrack }, controller.signal),
        )
        .then((h) => {
          if (!controller.signal.aborted)
            setObservations(h.observations(selectedTrack));
        })
        .catch((e) => {
          if (!controller.signal.aborted) setStorageError(message(e));
        });
    }
    return () => controller.abort();
  }, [view, selectedTrack, historyPaused, editState]);
  const halt = useCallback(() => {
    active.current = false;
    completeAbort.current?.abort();
    frameVersion.current++;
    cancelFrame.current?.();
    cancelFrame.current = null;
    if (!stream.current) video.current?.pause();
  }, []);
  const release = useCallback(
    (retainModel = false) => {
      epoch.current++;
      halt();
      batchAbort.current?.abort();
      batchAbort.current = null;
      cameraRequest.current?.abort();
      cameraRequest.current = null;
      if (!retainModel || loading.current || inFlight.current) {
        if (session.current) {
          if (loading.current || inFlight.current) session.current.close();
          else parkDetector(session.current);
        }
        session.current = null;
        referenceSession.current?.close();
        referenceSession.current = null;
      }
      loading.current = false;
      inFlight.current = false;
      workCanvas.current = null;
      tileCanvas.current = null;
      liveInput.current = null;
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      const v = video.current;
      if (v) {
        v.srcObject = null;
        v.removeAttribute('src');
        v.load();
      }
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = '';
      if (image.current && 'close' in image.current) image.current.close();
      image.current = null;
    },
    [halt],
  );
  useEffect(() => () => release(), [release]);
  function clear(preserveFilters = false) {
    release(true);
    setBatch(null);
    videoFile.current = null;
    completeCursor.current = null;
    setCompleteProgress(null);
    setCompleteStart('0');
    setCompleteEnd('');
    setEditState(null);
    setEditing(false);
    setEditSelection([]);
    setCopied(false);
    journal.current = null;
    sourceName.current = '';
    setStorageError('');
    historyEngine.current.reset();
    spatial.current.reset();
    setSpatialSnapshot(emptySpatial());
    lastAnalyzed.current = -1;
    setHistory([]);
    setSelectedTrack('');
    setView('current');
    setName('');
    setCaptureInfo('');
    setLoaded(false);
    setRunning(false);
    setFramePending(false);
    setTileProgress(null);
    setBusy(false);
    setStatus(session.current ? 'ready' : 'idle');
    setError('');
    setResult(null);
    if (!preserveFilters) {
      setCategory('');
      setTarget('');
    }
    setPosition(0);
    setDuration(0);
    const c = snapshot.current;
    if (c) {
      c.width = 1;
      c.height = 1;
    }
  }
  function switchSource(value: string) {
    clear();
    setSource(value as Source);
  }
  function draw(
    input: CanvasImageSource,
    w: number,
    h: number,
    target?: HTMLCanvasElement,
  ) {
    const c = target ?? snapshot.current;
    if (!c) throw new Error('Canvas unavailable');
    const size = fitDimensions(w, h, Number(edge));
    if (c.width !== size.width) c.width = size.width;
    if (c.height !== size.height) c.height = size.height;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(input, 0, 0, c.width, c.height);
    if (c === snapshot.current)
      c.parentElement?.style.setProperty(
        '--frame-aspect',
        String(c.width / c.height),
      );
    return c;
  }
  async function decodeImage(
    file: File,
  ): Promise<ImageBitmap | HTMLImageElement> {
    if (file.type.startsWith('video/')) throw new Error(t('invalidFile'));
    try {
      return await createImageBitmap(file);
    } catch {
      const tmp = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.src = tmp;
        await img.decode();
        return img;
      } finally {
        URL.revokeObjectURL(tmp);
      }
    }
  }
  async function chooseFiles(files: File[]) {
    if (!files.length || source === 'camera') return;
    if (source !== 'image' || files.length === 1) {
      await choose(files[0]!);
      return;
    }
    if (busy || inFlight.current) return;
    clear(true);
    const token = epoch.current,
      controller = new AbortController();
    batchAbort.current = controller;
    setBatch({ total: files.length, rows: [], running: true });
    setBusy(true);
    setFramePending(true);
    inFlight.current = true;
    const cancelled = () =>
      controller.signal.aborted || epoch.current !== token;
    const check = () => {
      if (cancelled()) throw new DOMException('Cancelled', 'AbortError');
    };
    try {
      const detector = await ensure(token);
      check();
      const work =
        workCanvas.current ??
        (workCanvas.current = document.createElement('canvas'));
      await runImageBatch(files, {
        signal: controller.signal,
        process: async (file, index) => {
          check();
          let bitmap: ImageBitmap | HTMLImageElement | null =
            await decodeImage(file);
          try {
            check();
            draw(
              bitmap,
              bitmap instanceof HTMLImageElement
                ? bitmap.naturalWidth
                : bitmap.width,
              bitmap instanceof HTMLImageElement
                ? bitmap.naturalHeight
                : bitmap.height,
              work,
            );
            const row = await analyzeImage(detector, bitmap, work, cancelled);
            check();
            if (image.current && 'close' in image.current)
              image.current.close();
            image.current = bitmap;
            bitmap = null;
            sourceName.current = file.name;
            setName(file.name);
            setLoaded(true);
            await publishFrame(row, work);
            return summarizeImage(index, file, row, threshold / 100, category);
          } finally {
            if (bitmap && 'close' in bitmap) bitmap.close();
          }
        },
        onResult: (item) => {
          if (epoch.current === token)
            setBatch((b) => (b ? { ...b, rows: [...b.rows, item] } : b));
        },
      });
    } catch (e) {
      if (!cancelled() && epoch.current === token) setError(message(e));
    } finally {
      if (batchAbort.current === controller) batchAbort.current = null;
      if (epoch.current === token) {
        inFlight.current = false;
        setBusy(false);
        setFramePending(false);
        setTileProgress(null);
        setBatch((b) => (b ? { ...b, running: false } : b));
      }
    }
  }
  async function choose(file: File) {
    clear(true);
    const token = epoch.current;
    setBusy(true);
    setName(file.name);
    sourceName.current = file.name;
    try {
      if (source === 'image') {
        if (file.type.startsWith('video/')) throw new Error(t('invalidFile'));
        const bitmap = await decodeImage(file);
        if (epoch.current !== token) {
          if ('close' in bitmap) bitmap.close();
          return;
        }
        image.current = bitmap;
        const w =
            bitmap instanceof HTMLImageElement
              ? bitmap.naturalWidth
              : bitmap.width,
          h =
            bitmap instanceof HTMLImageElement
              ? bitmap.naturalHeight
              : bitmap.height;
        draw(bitmap, w, h);
        setLoaded(true);
        const detector = await ensure(token);
        if (epoch.current === token) await processFrame(detector, token);
      } else if (source === 'video') {
        if (file.type && !file.type.startsWith('video/'))
          throw new Error(t('invalidFile'));
        const v = video.current;
        if (!v) throw new Error('Video unavailable');
        videoFile.current = file;
        url.current = URL.createObjectURL(file);
        v.src = url.current;
        v.load();
      }
    } catch (e) {
      if (epoch.current === token) {
        session.current?.close();
        session.current = null;
        setStatus('idle');
        setError(message(e));
      }
    } finally {
      if (epoch.current === token) setBusy(false);
    }
  }
  async function startCamera() {
    clear(true);
    const token = epoch.current,
      controller = new AbortController();
    cameraRequest.current = controller;
    setBusy(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error('Camera API unavailable in this WebView.');
      const media = await navigator.mediaDevices.getUserMedia(
        cameraConstraints(cameraId, cameraSize, Number(cameraFPS)),
      );
      if (epoch.current !== token || controller.signal.aborted) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      const v = video.current,
        track = media.getVideoTracks()[0];
      if (!v || !track) throw new Error('Camera unavailable');
      track.addEventListener(
        'ended',
        () => {
          if (epoch.current === token) {
            stopCamera();
            setError('Camera disconnected');
            void refreshCameras();
          }
        },
        { once: true },
      );
      v.srcObject = media;
      const label = track.label || t('camera');
      setName(label);
      sourceName.current = label;
      setCaptureInfo(cameraTrackLabel(track));
      await v.play();
      await waitForVideoFrame(v, controller.signal);
      if (epoch.current === token) {
        draw(v, v.videoWidth, v.videoHeight);
        setLoaded(true);
        void refreshCameras();
      }
    } catch (e) {
      if (epoch.current === token) {
        stream.current?.getTracks().forEach((track) => track.stop());
        stream.current = null;
        if (video.current) {
          video.current.pause();
          video.current.srcObject = null;
        }
        setLoaded(false);
        setCaptureInfo('');
        setError(message(e));
      }
    } finally {
      if (cameraRequest.current === controller) cameraRequest.current = null;
      if (epoch.current === token) setBusy(false);
    }
  }
  // In the desktop app an inactive/minimized document must not keep a camera
  // running in the background. Closing the tool releases it via release().
  useEffect(() => {
    if (source !== 'camera' || !desktopBuild) return;
    const hidden = () => {
      if (document.hidden && (stream.current || cameraRequest.current))
        stopCamera();
    };
    document.addEventListener('visibilitychange', hidden);
    return () => document.removeEventListener('visibilitychange', hidden);
  }, [source]);
  async function saveBlob(name: string, blob: Blob) {
    try {
      await saveLocalBlob(name, blob);
    } catch (e) {
      setError(message(e));
    }
  }
  async function detectLive(
    detector: LocalDetector,
    work: HTMLCanvasElement,
    inputEdge: number,
  ) {
    const size = detectorFrameSize(work.width, work.height, inputEdge);
    if (size.width === work.width && size.height === work.height)
      return detector.detect(work);
    const canvas =
      liveInput.current ??
      (liveInput.current = document.createElement('canvas'));
    if (canvas.width !== size.width) canvas.width = size.width;
    if (canvas.height !== size.height) canvas.height = size.height;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas unavailable');
    context.drawImage(work, 0, 0, size.width, size.height);
    return projectLiveResult(
      await detector.detect(canvas),
      work.width,
      work.height,
    );
  }

  async function ensure(token: number) {
    const models = modelOrder(modelChoice, source, mode, target);
    if (session.current && models.includes(session.current.model))
      return session.current;
    if (session.current) parkDetector(session.current);
    session.current = null;
    if (loading.current) throw new Error('Model is already loading');
    loading.current = true;
    setStatus('loading');
    let failure: unknown;
    try {
      for (const model of models) {
        if (epoch.current !== token)
          throw new DOMException('Cancelled', 'AbortError');
        const cached = takeDetector(backend, model),
          instance = cached ?? new LocalDetector();
        session.current = instance;
        try {
          if (!cached) await instance.open(backend, model);
          if (epoch.current !== token)
            throw new DOMException('Cancelled', 'AbortError');
          setStatus('ready');
          return instance;
        } catch (e) {
          instance.close();
          failure = e;
          if (epoch.current !== token) throw e;
          session.current = null;
        }
      }
      setStatus('idle');
      throw failure ?? new Error('Model initialization failed');
    } finally {
      if (epoch.current === token) loading.current = false;
    }
  }
  async function reviewImageLabels(
    row: FrameResult,
    im: ImageBitmap | HTMLImageElement,
    isCancelled: () => boolean,
  ) {
    let instance = referenceSession.current;
    try {
      if (!instance) {
        instance = new LocalDetector();
        referenceSession.current = instance;
        await instance.open(backend, 'lite2');
      }
      if (isCancelled()) throw new DOMException('Cancelled', 'AbortError');
      const w = im instanceof HTMLImageElement ? im.naturalWidth : im.width,
        h = im instanceof HTMLImageElement ? im.naturalHeight : im.height;
      const crop =
        tileCanvas.current ??
        (tileCanvas.current = document.createElement('canvas'));
      const reference = instance;
      const result = await reviewLabelsByRegion({
        primary: row.detections,
        width: w,
        height: h,
        outputWidth: row.width,
        outputHeight: row.height,
        threshold: threshold / 100,
        isCancelled,
        onProgress: (done, total) => {
          if (!isCancelled())
            setTileProgress({
              done: done + (row.tiles ?? 0),
              total: total + (row.tiles ?? 0),
            });
        },
        detect: async (tile) => {
          const size = tileInputSize(tile, 448);
          if (crop.width !== size.width) crop.width = size.width;
          if (crop.height !== size.height) crop.height = size.height;
          const ctx = crop.getContext('2d');
          if (!ctx) throw new Error('Canvas unavailable');
          ctx.clearRect(0, 0, crop.width, crop.height);
          ctx.drawImage(
            im,
            tile.x,
            tile.y,
            tile.width,
            tile.height,
            0,
            0,
            crop.width,
            crop.height,
          );
          const detected = await reference.detect(crop);
          if (detected.execution === 'main')
            await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
          return restoreTileSize(detected, tile);
        },
      });
      if (isCancelled()) throw new DOMException('Cancelled', 'AbortError');
      row.detections = result.detections;
      row.inferenceMs += result.inferenceMs;
      row.labelReview = {
        model: 'lite2',
        status: 'complete',
        inferenceMs: result.inferenceMs,
        passes: result.passes,
        referenceDetections: result.referenceDetections,
        tiles: result.tiles,
      };
    } catch (e) {
      instance?.close();
      if (referenceSession.current === instance)
        referenceSession.current = null;
      if (isCancelled()) throw e;
      row.labelReview = {
        model: 'lite2',
        status: 'unavailable',
        error: message(e),
      };
    }
  }

  function record(event: HistoryEvent) {
    if (!saveHistory) return Promise.resolve();
    if (!journal.current) {
      if (event.kind !== 'frame' && event.kind !== 'image')
        return Promise.resolve();
      journal.current = {
        session: newHistorySession(sourceName.current, source),
        seq: 0,
      };
    }
    const entry = journal.current;
    entry.session = {
      ...entry.session,
      ...(source === 'image' ? { imageThreshold: threshold / 100 } : {}),
      updated: Date.now(),
      frames:
        event.kind === 'image'
          ? 1
          : entry.session.frames + (event.kind === 'frame' ? 1 : 0),
    };
    const info = entry.session,
      seq = event.kind === 'image' ? (entry.seq = 1) : ++entry.seq;
    const task = journalQueue.current.then(() =>
      appendHistory(info, seq, event),
    );
    journalQueue.current = task.catch((e) => {
      if (journal.current === entry) setStorageError(message(e));
    });
    return journalQueue.current;
  }
  async function publishFrame(
    row: FrameResult,
    work: HTMLCanvasElement,
    time?: number,
    allowEqual = false,
  ) {
    const c = snapshot.current;
    if (!c) return;
    if (c.width !== work.width) c.width = work.width;
    if (c.height !== work.height) c.height = work.height;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(work, 0, 0);
    }
    c.parentElement?.style.setProperty(
      '--frame-aspect',
      String(c.width / c.height),
    );
    const raw = row.detections;
    const event: HistoryEvent = {
      kind: time === undefined ? 'image' : 'frame',
      time: time ?? 0,
      width: row.width,
      height: row.height,
      threshold: time === undefined ? 0 : threshold / 100,
      ...(allowEqual ? { allowEqual: true } : {}),
      detections: raw,
    };
    if (time !== undefined) {
      row.time = time;
      setPosition(time);
      lastAnalyzed.current = time;
      row.detections = historyEngine.current.update(
        row.detections,
        time,
        row.width,
        row.height,
        threshold / 100,
        allowEqual,
      );
      if (spatialConfig.mode !== 'off')
        setSpatialSnapshot(
          spatial.current.update(row.detections, time, row.width, row.height),
        );
    } else {
      journal.current = null;
      setSelectedTrack('');
      historyEngine.current.replaceImage(row.detections, row.width, row.height);
      setEditState(annotationState(row.detections));
      setEditing(false);
      setEditSelection([]);
      setCopied(false);
    }
    setHistory(historyEngine.current.summaries());
    setResult(row);
    await record(event);
  }
  async function analyzeImage(
    detector: LocalDetector,
    im: ImageBitmap | HTMLImageElement,
    work: HTMLCanvasElement,
    isCancelled: () => boolean,
  ): Promise<FrameResult> {
    const targetClass =
      mode === 'counter' && detectorSpec(detector.model).targetScores
        ? target
        : undefined;
    const inputEdge = detectorSpec(detector.model).inputEdge;
    const row = await detectTiles({
      width: im instanceof HTMLImageElement ? im.naturalWidth : im.width,
      height: im instanceof HTMLImageElement ? im.naturalHeight : im.height,
      outputWidth: work.width,
      outputHeight: work.height,
      grid: grid === 'auto' ? 3 : Number(grid),
      adaptive:
        mode === 'counter' && grid === 'auto'
          ? { inputEdge, threshold: threshold / 100 }
          : undefined,
      recovery:
        mode === 'counter'
          ? { inputEdge, threshold: threshold / 100 }
          : undefined,
      multiScale: mode === 'counter',
      classAgnostic: mode === 'counter',
      isCancelled,
      onProgress: (done, total) => {
        if (!isCancelled()) setTileProgress({ done, total });
      },
      detect: async (tile, recovery) => {
        const crop =
          tileCanvas.current ??
          (tileCanvas.current = document.createElement('canvas'));
        const size = tileInputSize(
          recovery
            ? { ...tile, width: recovery.width, height: recovery.height }
            : tile,
          inputEdge,
        );
        if (crop.width !== size.width) crop.width = size.width;
        if (crop.height !== size.height) crop.height = size.height;
        const ctx = crop.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');
        if (recovery) drawRecoveryInput(ctx, im, recovery);
        else {
          ctx.clearRect(0, 0, crop.width, crop.height);
          ctx.drawImage(
            im,
            tile.x,
            tile.y,
            tile.width,
            tile.height,
            0,
            0,
            crop.width,
            crop.height,
          );
        }
        const detected = await detector.detect(crop, targetClass);
        const result = recovery
          ? restoreRecoveryView(detected, recovery)
          : restoreTileSize(detected, tile);
        if (result.execution === 'main')
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        return result;
      },
    });
    if (isCancelled()) throw new DOMException('Cancelled', 'AbortError');
    row.model = detector.model;
    if (targetClass) row.targetCategory = targetClass;
    if (
      mode === 'counter' &&
      detectorSpec(detector.model).targetScores &&
      reviewLabels &&
      !targetClass &&
      row.detections.some((d) => d.score >= threshold / 100)
    ) {
      setTileProgress(null);
      await reviewImageLabels(row, im, isCancelled);
      if (isCancelled()) throw new DOMException('Cancelled', 'AbortError');
    }
    return row;
  }
  async function processFrame(detector: LocalDetector, token: number) {
    if (inFlight.current) return;
    inFlight.current = true;
    setFramePending(true);
    const version = frameVersion.current,
      work =
        workCanvas.current ??
        (workCanvas.current = document.createElement('canvas'));
    try {
      const v = video.current;
      let time: number | undefined;
      if (source === 'image') {
        const im = image.current;
        if (!im) throw new Error(t('invalidFile'));
        draw(
          im,
          im instanceof HTMLImageElement ? im.naturalWidth : im.width,
          im instanceof HTMLImageElement ? im.naturalHeight : im.height,
          work,
        );
      } else if (v && v.readyState >= 2 && v.videoWidth) {
        time = v.currentTime;
        if (lastAnalyzed.current === time) return;
        draw(v, v.videoWidth, v.videoHeight, work);
      } else throw new Error('Media is not ready');
      const im = source === 'image' ? image.current : null;
      const isCancelled = () =>
        epoch.current !== token || frameVersion.current !== version;
      const row = im
        ? await analyzeImage(detector, im, work, isCancelled)
        : await detectLive(
            detector,
            work,
            detectorSpec(detector.model).inputEdge,
          );
      if (isCancelled()) return;
      row.model = detector.model;
      await publishFrame(row, work, time);
    } catch (e) {
      if (epoch.current === token && frameVersion.current === version) throw e;
    } finally {
      if (epoch.current === token) {
        inFlight.current = false;
        setFramePending(false);
        setTileProgress(null);
      }
    }
  }
  async function analyzeComplete() {
    const file = videoFile.current;
    if (
      source !== 'video' ||
      !file ||
      !loaded ||
      busy ||
      inFlight.current ||
      active.current
    )
      return;
    let range: { start: number; end: number };
    try {
      range = validateVideoRange(
        Number(completeStart),
        completeEnd.trim() ? Number(completeEnd) : duration,
        duration,
      );
    } catch (e) {
      setError(message(e));
      return;
    }
    const key = JSON.stringify([range, modelChoice, backend, threshold, edge]);
    const resume =
      completeCursor.current?.key === key
        ? completeCursor.current.checkpoint
        : undefined;
    const token = epoch.current,
      controller = new AbortController();
    completeAbort.current = controller;
    setError('');
    setBusy(true);
    setFramePending(true);
    inFlight.current = true;
    try {
      const detector = await ensure(token);
      controller.signal.throwIfAborted();
      if (epoch.current !== token) return;
      video.current?.pause();
      if (!resume) {
        if (historyEngine.current.summaries().length) {
          historyEngine.current.discontinuity();
          spatial.current.discontinuity();
          await record({ kind: 'break' });
        }
        completeCursor.current = null;
        setCompleteProgress(null);
      }
      active.current = true;
      setRunning(true);
      setBusy(false);
      const { decodeVideo } = await import('./decode-video');
      controller.signal.throwIfAborted();
      const work =
        workCanvas.current ??
        (workCanvas.current = document.createElement('canvas'));
      const inputEdge = detectorSpec(detector.model).inputEdge;
      const count = await decodeVideo(file, {
        ...range,
        resume,
        signal: controller.signal,
        process: async (sample, time) => {
          controller.signal.throwIfAborted();
          const size = fitDimensions(
            sample.displayWidth,
            sample.displayHeight,
            Number(edge),
          );
          if (work.width !== size.width) work.width = size.width;
          if (work.height !== size.height) work.height = size.height;
          const ctx = work.getContext('2d', { alpha: false });
          if (!ctx) throw new Error('Canvas unavailable');
          sample.draw(ctx, 0, 0, work.width, work.height);
          const row = await detectLive(detector, work, inputEdge);
          controller.signal.throwIfAborted();
          if (epoch.current !== token)
            throw new DOMException('Cancelled', 'AbortError');
          row.model = detector.model;
          await publishFrame(row, work, time, true);
        },
        onProgress: (checkpoint) => {
          if (epoch.current === token) {
            completeCursor.current = { key, checkpoint };
            setCompleteProgress(checkpoint);
          }
        },
      });
      if (!count) throw new Error('No video frames in the selected range');
      if (epoch.current === token) {
        historyEngine.current.finish();
        spatial.current.discontinuity();
        await record({ kind: 'finish' });
        setHistory(historyEngine.current.summaries());
        completeCursor.current = null;
      }
    } catch (e) {
      if (epoch.current === token && !controller.signal.aborted) {
        setError(message(e));
        session.current?.close();
        session.current = null;
        setStatus('idle');
      }
    } finally {
      if (completeAbort.current === controller) completeAbort.current = null;
      if (epoch.current === token) {
        active.current = false;
        inFlight.current = false;
        setFramePending(false);
        setRunning(false);
        setBusy(false);
      }
    }
  }
  async function analyze(continuous = false) {
    if (
      !loaded ||
      busy ||
      loading.current ||
      active.current ||
      inFlight.current
    )
      return;
    const token = epoch.current;
    setError('');
    setBusy(true);
    if (source === 'video' && completeProgress) {
      completeCursor.current = null;
      setCompleteProgress(null);
      historyEngine.current.discontinuity();
      spatial.current.discontinuity();
      await record({ kind: 'break' });
      lastAnalyzed.current = -1;
    }
    try {
      const detector = await ensure(token);
      if (epoch.current !== token) return;
      if (!continuous) {
        await processFrame(detector, token);
        return;
      }
      const v = video.current;
      if (!v) throw new Error('Video unavailable');
      if (source === 'video' && v.ended) {
        historyEngine.current.discontinuity();
        spatial.current.discontinuity();
        void record({ kind: 'break' });
        lastAnalyzed.current = -1;
        setHistory(historyEngine.current.summaries());
        v.currentTime = 0;
      }
      await v.play();
      if (epoch.current !== token) return;
      active.current = true;
      setRunning(true);
      last.current = -1;
      const loopVersion = frameVersion.current;
      const tick = async () => {
        if (
          epoch.current !== token ||
          frameVersion.current !== loopVersion ||
          !active.current
        )
          return;
        if (v.ended || v.paused) {
          if (v.ended) {
            historyEngine.current.finish();
            spatial.current.discontinuity();
            void record({ kind: 'finish' });
            setHistory(historyEngine.current.summaries());
          }
          halt();
          setRunning(false);
          return;
        }
        const started = performance.now();
        if (v.readyState >= 2 && v.currentTime !== last.current) {
          try {
            last.current = v.currentTime;
            await processFrame(detector, token);
          } catch (e) {
            if (
              epoch.current === token &&
              frameVersion.current === loopVersion
            ) {
              halt();
              session.current?.close();
              session.current = null;
              setStatus('idle');
              setRunning(false);
              setError(message(e));
            }
            return;
          }
        }
        if (
          epoch.current === token &&
          frameVersion.current === loopVersion &&
          active.current
        )
          cancelFrame.current = scheduleVideoFrame(
            v,
            frameDelay(Number(rate), performance.now() - started),
            () => void tick(),
          );
      };
      cancelFrame.current = scheduleVideoFrame(v, 0, () => void tick());
    } catch (e) {
      if (epoch.current === token) {
        session.current?.close();
        session.current = null;
        setStatus('idle');
        setError(message(e));
      }
    } finally {
      if (epoch.current === token) setBusy(false);
    }
  }
  function changeSpatial(config: SpatialConfig) {
    if (busy || running || framePending) return;
    spatial.current.reset(config);
    setSpatialConfig(config);
    setSpatialSnapshot(emptySpatial());
  }
  function changeModel(value: string) {
    halt();
    spatial.current.discontinuity();
    setRunning(false);
    if (session.current) {
      if (inFlight.current || loading.current) session.current.close();
      else parkDetector(session.current);
    }
    session.current = null;
    referenceSession.current?.close();
    referenceSession.current = null;
    setModelChoice(value as 'auto' | DetectorModel);
    if (!supportsTarget(value as 'auto' | DetectorModel)) setTarget('');
    setStatus('idle');
  }
  function changeBackend(value: string) {
    halt();
    spatial.current.discontinuity();
    setRunning(false);
    if (session.current) {
      if (inFlight.current || loading.current) session.current.close();
      else parkDetector(session.current);
    }
    session.current = null;
    referenceSession.current?.close();
    referenceSession.current = null;
    setBackend(value as Backend);
    setStatus('idle');
  }
  useEffect(() => {
    const c = overlay.current;
    if (!c) return;
    const raw = snapshot.current;
    if (!raw) return;
    if (c.width !== raw.width) c.width = raw.width;
    if (c.height !== raw.height) c.height = raw.height;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, c.width, c.height);
      if (scanRegions && result?.counterScan) {
        const scan = result.counterScan,
          sx = c.width / scan.sourceWidth,
          sy = c.height / scan.sourceHeight;
        ctx.save();
        ctx.lineWidth = Math.max(1, c.width / 640);
        ctx.strokeStyle = 'rgba(255,255,255,.7)';
        const recovered = new Set(scan.recoveryPasses?.map((p) => p.tileIndex));
        scan.tiles.forEach((tile, index) => {
          ctx.setLineDash(recovered.has(index) ? [5, 3] : []);
          ctx.strokeRect(
            tile.x * sx,
            tile.y * sy,
            tile.width * sx,
            tile.height * sy,
          );
        });
        ctx.restore();
      }
      if (boxes && result)
        paint(
          ctx,
          visible,
          result.width,
          labels,
          mode === 'counter',
          source === 'image',
        );
      if (source !== 'image' && loaded)
        drawSpatial(ctx, spatialConfig, c.width, c.height);
    }
  }, [
    visible,
    boxes,
    labels,
    result,
    loaded,
    mode,
    source,
    scanRegions,
    spatialConfig,
  ]);
  async function exportHistory(kind: 'json' | 'csv') {
    try {
      const ids = new Set(filteredHistory.map((d) => d.id)),
        id = journal.current?.session.id;
      await journalQueue.current;
      const rows =
        kind === 'json'
          ? (id ? await readHistory(id) : historyEngine.current)
              .export()
              .filter((d) => ids.has(d.id))
          : [];
      await saveBlob(
        `object-history.${kind}`,
        new Blob(
          [
            kind === 'json'
              ? JSON.stringify(
                  {
                    source: name,
                    sourceType: source,
                    observationsSaved: !!id,
                    tracks: rows,
                  },
                  null,
                  2,
                )
              : historyCSV(filteredHistory),
          ],
          {
            type:
              kind === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
          },
        ),
      );
    } catch (e) {
      setStorageError(message(e));
    }
  }
  function stopCamera() {
    epoch.current++;
    halt();
    cameraRequest.current?.abort();
    cameraRequest.current = null;
    if (inFlight.current || loading.current) {
      session.current?.close();
      session.current = null;
      setStatus('idle');
    }
    inFlight.current = false;
    loading.current = false;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) {
      video.current.pause();
      video.current.srcObject = null;
    }
    setCaptureInfo('');
    historyEngine.current.finish();
    spatial.current.discontinuity();
    void record({ kind: 'finish' });
    setHistory(historyEngine.current.summaries());
    setRunning(false);
    setFramePending(false);
    setBusy(false);
  }
  function resetHistory() {
    completeCursor.current = null;
    setCompleteProgress(null);
    setEditState(null);
    setEditing(false);
    setEditSelection([]);
    const id = journal.current?.session.id;
    journal.current = null;
    if (id) {
      journalQueue.current = journalQueue.current
        .then(() => deleteHistory(id))
        .catch((e) => setStorageError(message(e)));
    }
    historyEngine.current.reset();
    spatial.current.reset();
    setSpatialSnapshot(emptySpatial());
    lastAnalyzed.current = -1;
    setHistory([]);
    setSelectedTrack('');
    setResult(null);
  }
  function selectAnnotation(id: string, append: boolean) {
    setEditSelection((v) =>
      !id
        ? []
        : append
          ? v.includes(id)
            ? v.filter((x) => x !== id)
            : [...v, id]
          : [id],
    );
    const row = effectiveRows.find((r) => r.id === id);
    if (row && !append) setEditLabel(row.label);
  }
  function editAnnotation(action: AnnotationAction) {
    if (!result || !editState || source !== 'image' || busy || framePending)
      return;
    try {
      const next = changeAnnotations(
        editState,
        action,
        result.width,
        result.height,
      );
      setEditState(next);
      setEditSelection((v) =>
        v.filter((id) => next.present.some((r) => r.id === id)),
      );
      historyEngine.current.replaceImage(
        next.present,
        result.width,
        result.height,
      );
      setHistory(historyEngine.current.summaries());
      void record({
        kind: 'image',
        time: 0,
        width: result.width,
        height: result.height,
        threshold: 0,
        detections: next.present,
      });
      setError('');
    } catch (e) {
      setError(message(e));
    }
  }
  async function exportDataset() {
    if (!result || !image.current || source !== 'image') return;
    try {
      const im = image.current;
      const original = {
        width: im instanceof HTMLImageElement ? im.naturalWidth : im.width,
        height: im instanceof HTMLImageElement ? im.naturalHeight : im.height,
      };
      const { datasetFiles } = await import('./annotation-export');
      const files = datasetFiles(
          datasetFormat,
          visible,
          name,
          result,
          original,
        ),
        entries = Object.entries(files);
      if (entries.length > 1) {
        const { zipSync, strToU8 } = await import('fflate');
        const bytes = zipSync(
          Object.fromEntries(
            entries.map(([key, value]) => [key, strToU8(value)]),
          ),
        );
        await saveBlob(
          'annotations.zip',
          new Blob([new Uint8Array(bytes)], { type: 'application/zip' }),
        );
      } else {
        const entry = entries[0];
        if (entry)
          await saveBlob(
            entry[0],
            new Blob([entry[1]], {
              type:
                datasetFormat === 'svg'
                  ? 'image/svg+xml'
                  : datasetFormat === 'voc'
                    ? 'application/xml'
                    : 'application/json',
            }),
          );
      }
    } catch (e) {
      setError(message(e));
    }
  }
  async function copyResults() {
    try {
      await navigator.clipboard.writeText(
        mode === 'counter'
          ? groups.map((g) => `${g.label}: ${g.count}`).join('\n')
          : csv(visible),
      );
      setCopied(true);
    } catch (e) {
      setError(message(e));
    }
  }
  function exportData(kind: string) {
    if (!result) return;
    if (kind === 'json') {
      saveBlob(
        `${mode}.json`,
        new Blob(
          [
            JSON.stringify(
              {
                ...result,
                ...(source === 'image' && editState?.past.length
                  ? { modelDetections: result.detections }
                  : {}),
                detections:
                  source === 'image' && mode === 'counter'
                    ? visible.map((d, index) => ({
                        ...d,
                        displayIndex: index + 1,
                      }))
                    : visible,
                counts: groups,
                source: name,
                threshold: threshold / 100,
                category: category || null,
              },
              null,
              2,
            ),
          ],
          { type: 'application/json' },
        ),
      );
    } else if (kind === 'csv') {
      saveBlob(
        `${mode}.csv`,
        new Blob(
          [
            mode === 'counter'
              ? 'class,count\r\n' +
                groups
                  .map((g) => `"${g.label.replaceAll('"', '""')}",${g.count}`)
                  .join('\r\n')
              : csv(visible),
          ],
          { type: 'text/csv;charset=utf-8' },
        ),
      );
    } else {
      const raw = snapshot.current;
      if (!raw) return;
      const c = document.createElement('canvas');
      c.width = raw.width;
      c.height = raw.height;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(raw, 0, 0);
      if (boxes)
        paint(
          ctx,
          visible,
          c.width,
          labels,
          mode === 'counter',
          source === 'image',
        );
      c.toBlob((blob) => {
        if (blob) saveBlob('annotated.png', blob);
        else setError('PNG encoding failed');
      }, 'image/png');
    }
  }
  function fullScreen() {
    const el = stage.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      void document.exitFullscreen().catch((e) => setError(message(e)));
      return;
    }
    if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => setSettingsOpen(false));
    } else setSettingsOpen(false);
  }
  async function openOrganizer() {
    if (busy || running || framePending) return;
    if (
      (loaded || batch?.rows.length) &&
      !(await confirm({
        title: t('photoOrganizer'),
        description: t('photoDiscard'),
        confirmLabel: t('photoOrganizer'),
      }))
    )
      return;
    navigate(route(locale, 'photo-organizer'));
  }
  return (
    <div className="vision-page">
      <header className="vision-page-heading">
        <h1>{toolGuide(locale)[page].heading}</h1>
        <div className="vision-actions">
          <Button
            variant="outline"
            disabled={busy || running || framePending}
            onClick={() => void openOrganizer()}
          >
            <FolderOpen size={16} />
            {t('photoOrganizer')}
          </Button>
          <Button
            variant="outline"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-expanded={settingsOpen}
          >
            <Settings2 size={16} />
            {t('settings')}
          </Button>
        </div>
      </header>
      <AdSlot placement="top" locale={locale} />
      <div className="vision-workspace" data-settings={settingsOpen}>
        <div className="vision-work">
          <Panel
            title={t('source')}
            actions={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => clear()}
                disabled={!name && !busy && !stream.current}
              >
                <Trash2 size={16} />
                {t('clear')}
              </Button>
            }
          >
            <div className="vision-toolbar">
              <SegmentedControl
                value={source}
                onChange={switchSource}
                label={t('source')}
                options={[
                  {
                    value: 'image',
                    label: (
                      <>
                        <ImageIcon size={16} />
                        {t('image')}
                      </>
                    ),
                  },
                  {
                    value: 'video',
                    label: (
                      <>
                        <Video size={16} />
                        {t('video')}
                      </>
                    ),
                  },
                  {
                    value: 'camera',
                    label: (
                      <>
                        <Camera size={16} />
                        {t('camera')}
                      </>
                    ),
                  },
                ]}
              />
              <div className="vision-actions">
                {loaded && source === 'camera' && !stream.current && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => void startCamera()}
                  >
                    <Camera size={16} />
                    {t('startCamera')}
                  </Button>
                )}
                {loaded && source !== 'camera' && (
                  <Button
                    variant="outline"
                    disabled={busy || running || framePending}
                    onClick={() => fileInput.current?.click()}
                  >
                    <ImagePlus size={16} />
                    {t(source === 'image' ? 'chooseImages' : 'choose')}
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="icon"
                  disabled={!loaded}
                  onClick={fullScreen}
                  aria-label={t('fullscreen')}
                  title={t('fullscreen')}
                >
                  <Maximize size={16} />
                </Button>
              </div>
            </div>
            {source !== 'image' && (
              <div className="vision-spatial-selector">
                <label>{t('spatialAnalytics')}</label>
                <SelectField
                  label={t('spatialAnalytics')}
                  disabled={busy || running || framePending}
                  value={spatialConfig.mode}
                  onChange={(v) =>
                    changeSpatial({ ...spatialConfig, mode: v as SpatialMode })
                  }
                  options={[
                    { value: 'off', label: t('spatialOff') },
                    { value: 'line', label: t('spatialLine') },
                    { value: 'region', label: t('spatialRegion') },
                    {
                      value: 'both',
                      label: `${t('spatialLine')} + ${t('spatialRegion')}`,
                    },
                  ]}
                />
              </div>
            )}
            {source === 'camera' && (
              <div className="vision-camera-controls">
                <SelectField
                  label={t('camera')}
                  value={cameraId}
                  onChange={setCameraId}
                  disabled={busy || !!stream.current}
                  options={[
                    { value: '', label: t('auto') },
                    ...cameraOptions,
                    ...(cameraId &&
                    !cameraOptions.some((c) => c.value === cameraId)
                      ? [
                          {
                            value: cameraId,
                            label: t('camera'),
                            disabled: true,
                          },
                        ]
                      : []),
                  ]}
                />
                <SelectField
                  label={`${t('camera')} · ${t('previewResolution')}`}
                  value={cameraSize}
                  onChange={(v) => setCameraSize(v as CameraSize)}
                  disabled={busy || !!stream.current}
                  options={cameraSizes.map((value) => ({
                    value,
                    label: value.replace('x', ' × '),
                  }))}
                />
                <SelectField
                  label={`${t('camera')} · FPS`}
                  value={cameraFPS}
                  onChange={setCameraFPS}
                  disabled={busy || !!stream.current}
                  options={['15', '30', '60'].map((value) => ({
                    value,
                    label: `${value} FPS`,
                  }))}
                />
              </div>
            )}
            <FileInput
              ref={fileInput}
              multiple={source === 'image'}
              disabled={busy || running || framePending}
              accept={source === 'image' ? 'image/*' : 'video/*'}
              onChange={(e) => {
                void chooseFiles(Array.from(e.target.files ?? []));
                e.target.value = '';
              }}
            />
            <div className="vision-actions">
              <Button
                disabled={
                  !loaded ||
                  busy ||
                  running ||
                  framePending ||
                  (source === 'camera' && !stream.current)
                }
                onClick={() => void analyze()}
              >
                {busy ? (
                  <LoaderCircle className="animate-spin" size={16} />
                ) : (
                  <Scan size={16} />
                )}
                {tileProgress
                  ? `${t('analyzing')} ${tileProgress.done}/${tileProgress.total}`
                  : busy
                    ? t('loading')
                    : t('run')}
              </Button>
              {source !== 'image' &&
                (running ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      halt();
                      setRunning(false);
                    }}
                  >
                    <Pause size={16} />
                    {t('pause')}
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    disabled={
                      !loaded ||
                      busy ||
                      framePending ||
                      (source === 'camera' && !stream.current)
                    }
                    onClick={() => void analyze(true)}
                  >
                    <Play size={16} />
                    {t('play')}
                  </Button>
                ))}
              {source === 'camera' && stream.current && (
                <Button variant="outline" onClick={stopCamera}>
                  {t('stop')}
                </Button>
              )}
            </div>
            <div
              ref={stage}
              className={`vision-stage ${drag ? 'drag' : ''}`}
              onDragOver={(e) => {
                if (source !== 'camera') {
                  e.preventDefault();
                  setDrag(true);
                }
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                if (!busy && !running && !framePending)
                  void chooseFiles(Array.from(e.dataTransfer.files));
              }}
            >
              {!loaded && (
                <div className="vision-drop">
                  {source === 'camera' ? (
                    <>
                      <Camera size={40} />
                      <Button
                        disabled={busy || !!stream.current}
                        onClick={() => void startCamera()}
                      >
                        <Camera size={17} />
                        {t('startCamera')}
                      </Button>
                    </>
                  ) : (
                    <>
                      <ImagePlus size={40} />
                      <Button
                        disabled={busy}
                        onClick={() => fileInput.current?.click()}
                      >
                        <ImagePlus size={16} />
                        {t(source === 'image' ? 'chooseImages' : 'choose')}
                      </Button>
                      <span>{t('dropShort')}</span>
                    </>
                  )}
                </div>
              )}
              <video
                ref={video}
                playsInline
                muted
                className={
                  source === 'camera' &&
                  loaded &&
                  !running &&
                  !result &&
                  !!stream.current &&
                  spatialConfig.mode === 'off'
                    ? 'vision-live-video'
                    : 'vision-hidden-video'
                }
                onLoadedData={() => {
                  const v = video.current;
                  if (
                    source === 'image' ||
                    !v ||
                    !v.videoWidth ||
                    (source === 'camera' && !stream.current) ||
                    (source === 'video' && !v.getAttribute('src'))
                  )
                    return;
                  try {
                    draw(v, v.videoWidth, v.videoHeight);
                    setLoaded(true);
                    setDuration(Number.isFinite(v.duration) ? v.duration : 0);
                  } catch (e) {
                    setError(message(e));
                  }
                }}
                onSeeked={() => {
                  const v = video.current;
                  if (
                    source === 'image' ||
                    !v ||
                    active.current ||
                    !v.videoWidth
                  )
                    return;
                  try {
                    draw(v, v.videoWidth, v.videoHeight);
                    setPosition(v.currentTime);
                    setResult(null);
                  } catch (e) {
                    setError(message(e));
                  }
                }}
                onError={() => {
                  if (
                    video.current?.getAttribute('src') ||
                    video.current?.srcObject
                  ) {
                    if (source === 'camera') stopCamera();
                    else {
                      halt();
                      setRunning(false);
                    }
                    setLoaded(false);
                    setError(t('invalidFile'));
                  }
                }}
              />
              <Button
                className="vision-exit-fullscreen"
                size="icon"
                variant="outline"
                onClick={fullScreen}
                aria-label={t('close')}
              >
                <Minimize size={18} />
              </Button>
              <div className="vision-preview" hidden={!loaded}>
                <div className="vision-canvas">
                  <canvas ref={snapshot} aria-label={t('preview')} />
                  <canvas
                    ref={overlay}
                    className="vision-overlay"
                    aria-hidden="true"
                  />
                  {editing &&
                    source === 'image' &&
                    result &&
                    !busy &&
                    !framePending && (
                      <Suspense fallback={null}>
                        <AnnotationOverlay
                          rows={visible}
                          width={result.width}
                          height={result.height}
                          mode={editMode}
                          selected={editSelection}
                          multi={editMulti}
                          label={editLabel}
                          onSelect={selectAnnotation}
                          onAction={editAnnotation}
                        />
                      </Suspense>
                    )}
                </div>
              </div>
            </div>
            {source === 'image' && result && editState && (
              <>
                <div className="vision-actions">
                  <Button
                    variant={editing ? 'default' : 'outline'}
                    size="sm"
                    disabled={busy || framePending}
                    onClick={() => {
                      setEditing((v) => !v);
                      setEditSelection([]);
                      setBoxes(true);
                    }}
                  >
                    {t('annotationEdit')}
                  </Button>
                </div>
                {editing && !busy && !framePending && (
                  <Suspense fallback={null}>
                    <AnnotationControls
                      state={editState}
                      rows={visible}
                      mode={editMode}
                      setMode={setEditMode}
                      selected={editSelection}
                      onSelect={selectAnnotation}
                      multi={editMulti}
                      setMulti={setEditMulti}
                      label={editLabel}
                      setLabel={setEditLabel}
                      onAction={editAnnotation}
                    />
                  </Suspense>
                )}
              </>
            )}
            {name && (
              <span className="vision-filename" title={name} dir="auto">
                {name}
                {captureInfo && (
                  <>
                    {' '}
                    · <bdi>{captureInfo}</bdi>
                  </>
                )}
              </span>
            )}
            {source === 'video' && loaded && duration > 0 && (
              <div className="vision-annotation-fields">
                <label>
                  {t('completeStart')}
                  <Input
                    dir="ltr"
                    inputMode="decimal"
                    value={completeStart}
                    disabled={busy || running || framePending}
                    onChange={(e) => {
                      setCompleteStart(e.target.value);
                      completeCursor.current = null;
                      setCompleteProgress(null);
                    }}
                  />
                </label>
                <label>
                  {t('completeEnd')}
                  <Input
                    dir="ltr"
                    inputMode="decimal"
                    placeholder={String(duration)}
                    value={completeEnd}
                    disabled={busy || running || framePending}
                    onChange={(e) => {
                      setCompleteEnd(e.target.value);
                      completeCursor.current = null;
                      setCompleteProgress(null);
                    }}
                  />
                </label>
                <Button
                  disabled={busy || running || framePending}
                  onClick={() => void analyzeComplete()}
                >
                  {t('completeVideo')}
                </Button>
                {completeProgress && (
                  <bdi>
                    {completeProgress.processed.toLocaleString()} ·{' '}
                    {completeProgress.timestamp.toFixed(2)} s
                  </bdi>
                )}
              </div>
            )}
            {source === 'video' && loaded && duration > 0 && (
              <div className="vision-seek" dir="ltr">
                <Slider
                  min={0}
                  max={duration}
                  step={0.01}
                  value={position}
                  disabled={running || busy || framePending}
                  aria-label={t('video')}
                  onChange={(e) => {
                    const v = video.current;
                    if (v) {
                      completeCursor.current = null;
                      setCompleteProgress(null);
                      frameVersion.current++;
                      historyEngine.current.discontinuity();
                      spatial.current.discontinuity();
                      void record({ kind: 'break' });
                      lastAnalyzed.current = -1;
                      setHistory(historyEngine.current.summaries());
                      setResult(null);
                      v.currentTime = Number(e.target.value);
                      setPosition(v.currentTime);
                    }
                  }}
                />
                <small>
                  {position.toFixed(1)} / {duration.toFixed(1)} s
                </small>
              </div>
            )}
            {storageError && (
              <p role="alert" className="vision-error">
                {t('historySaveError')}: <span dir="auto">{storageError}</span>
              </p>
            )}
            {error && (
              <p role="alert" className="vision-error">
                {t('error')}: <span dir="auto">{error}</span>
              </p>
            )}
          </Panel>
        </div>
        {settingsOpen && (
          <aside className="vision-controls">
            <Panel title={t('settings')}>
              <StatusIndicator state="neutral" label={t(status)} />
              <label className="vision-check">
                <Checkbox
                  checked={saveHistory}
                  disabled={loaded || busy || running || framePending}
                  onCheckedChange={(v) => {
                    setSaveHistory(v === true);
                    try {
                      localStorage.setItem(
                        'visionlab:save-history',
                        String(v === true),
                      );
                    } catch {
                      /* session-only preference */
                    }
                  }}
                />
                {t('historyEnabled')}
              </label>
              <div className="vision-field">
                <label>{t('device')}</label>
                <SelectField
                  label={t('device')}
                  value={backend}
                  disabled={busy || running || framePending}
                  onChange={changeBackend}
                  options={[
                    { value: 'auto', label: t('auto') },
                    { value: 'CPU', label: 'CPU' },
                    { value: 'GPU', label: 'GPU' },
                  ]}
                />
              </div>
              <div className="vision-field">
                <label>{t('model')}</label>
                <SelectField
                  label={t('model')}
                  value={modelChoice}
                  disabled={busy || running || framePending}
                  onChange={changeModel}
                  options={[
                    { value: 'auto', label: t('auto') },
                    ...models.map((m) => ({
                      value: m.id,
                      label: modelOptionLabel(m),
                      disabled:
                        m.id !== modelChoice &&
                        (installed ? !installed.includes(m.id) : m.optional),
                    })),
                  ]}
                />
              </div>
              {source === 'image' &&
                mode === 'counter' &&
                supportsTarget(modelChoice) && (
                  <div className="vision-field">
                    <label>{t('targetCategory')}</label>
                    <SelectField
                      label={t('targetCategory')}
                      value={target}
                      disabled={busy || framePending}
                      onChange={(v) => {
                        setTarget(v);
                        setCategory('');
                      }}
                      options={[
                        { value: '', label: t('all') },
                        ...cocoLabels.map((label) => ({ value: label, label })),
                      ]}
                    />
                  </div>
                )}
              {source === 'image' &&
                mode === 'counter' &&
                supportsTarget(modelChoice) &&
                !target && (
                  <label className="vision-check">
                    <Checkbox
                      checked={reviewLabels}
                      disabled={busy || framePending}
                      onCheckedChange={(v) => {
                        setReviewLabels(v === true);
                        if (!v) {
                          referenceSession.current?.close();
                          referenceSession.current = null;
                        }
                      }}
                    />
                    {t('referenceLabels')}
                  </label>
                )}
              {source === 'image' && (
                <div className="vision-field">
                  <label>{t('detail')}</label>
                  <SelectField
                    label={t('detail')}
                    value={grid}
                    disabled={busy || framePending}
                    onChange={setGrid}
                    options={[
                      ...(mode === 'counter'
                        ? [{ value: 'auto', label: t('adaptiveScan') }]
                        : []),
                      { value: '1', label: t('fastScan') },
                      { value: '3', label: t('smallScan') },
                      { value: '5', label: t('denseScan') },
                      { value: '8', label: t('veryDenseScan') },
                    ]}
                  />
                </div>
              )}
              <div className="vision-field">
                <label>
                  {t('confidence')} <b dir="ltr">{threshold}%</b>
                </label>
                <Slider
                  min={5}
                  max={95}
                  step={1}
                  value={threshold}
                  disabled={running || busy || framePending}
                  aria-label={t('confidence')}
                  onChange={(e) => {
                    setThreshold(Number(e.target.value));
                    if (source !== 'image' && spatialConfig.mode !== 'off') {
                      spatial.current.reset();
                      setSpatialSnapshot(emptySpatial());
                    }
                  }}
                />
              </div>
              <div className="vision-field">
                <label>{t('category')}</label>
                <SelectField
                  label={t('category')}
                  value={category}
                  disabled={!!batch?.running}
                  onChange={setCategory}
                  options={[
                    { value: '', label: t('all') },
                    ...Array.from(
                      new Set([...choices, ...(category ? [category] : [])]),
                    ).map((label) => ({ value: label, label })),
                  ]}
                />
              </div>
              <div className="vision-field">
                <label>
                  {t(source === 'image' ? 'previewResolution' : 'resolution')}
                </label>
                <SelectField
                  label={t(
                    source === 'image' ? 'previewResolution' : 'resolution',
                  )}
                  value={edge}
                  disabled={busy || running || framePending}
                  onChange={setEdge}
                  options={[
                    '320',
                    '480',
                    '640',
                    '960',
                    '1280',
                    '1920',
                    '2560',
                  ].map((value) => ({ value, label: `${value} px` }))}
                />
              </div>
              {source !== 'image' && (
                <div className="vision-field">
                  <label>{t('rate')}</label>
                  <SelectField
                    label={t('rate')}
                    value={rate}
                    disabled={busy || running || framePending}
                    onChange={setRate}
                    options={['1', '2', '5', '10', '15', '20', '30'].map(
                      (value) => ({ value, label: `${value} FPS` }),
                    )}
                  />
                </div>
              )}
              <label className="vision-check">
                <Checkbox
                  checked={boxes}
                  onCheckedChange={(v) => setBoxes(v === true)}
                />
                {t('boxes')}
              </label>
              <label className="vision-check">
                <Checkbox
                  checked={labels}
                  disabled={!boxes}
                  onCheckedChange={(v) => setLabels(v === true)}
                />
                {t('labels')}
              </label>
              {source === 'image' && mode === 'counter' && (
                <label className="vision-check">
                  <Checkbox
                    checked={scanRegions}
                    disabled={!result?.counterScan}
                    onCheckedChange={(v) => setScanRegions(v === true)}
                  />
                  {t('scanRegions')}
                </label>
              )}
            </Panel>
          </aside>
        )}
      </div>
      {source !== 'image' && spatialConfig.mode !== 'off' && (
        <Suspense
          fallback={<LoaderCircle size={16} className="animate-spin" />}
        >
          <SpatialPanel
            config={spatialConfig}
            snapshot={spatialSnapshot}
            category={category}
            disabled={busy || running || framePending}
            onChange={changeSpatial}
            onReset={() => changeSpatial(spatialConfig)}
            onExport={() =>
              void saveBlob(
                'spatial-analysis.json',
                new Blob(
                  [
                    JSON.stringify(
                      {
                        source: name,
                        config: spatialConfig,
                        ...spatialSnapshot,
                      },
                      null,
                      2,
                    ),
                  ],
                  { type: 'application/json' },
                ),
              )
            }
          />
        </Suspense>
      )}
      {source === 'image' && batch && (
        <Panel
          title={t('batchImages')}
          actions={
            <div className="vision-actions">
              {batch.running ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => batchAbort.current?.abort()}
                >
                  {t('cancel')}
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setBatch(null)}
                >
                  {t('clear')}
                </Button>
              )}
              {['json', 'csv'].map((format) => (
                <Button
                  key={format}
                  size="sm"
                  variant="outline"
                  disabled={!batch.rows.length}
                  onClick={() =>
                    void saveBlob(
                      `image-batch.${format}`,
                      new Blob(
                        [
                          format === 'csv'
                            ? batchCSV(batch.rows)
                            : JSON.stringify(
                                {
                                  totalFiles: batch.total,
                                  processedFiles: batch.rows.length,
                                  results: batch.rows,
                                },
                                null,
                                2,
                              ),
                        ],
                        {
                          type:
                            format === 'csv'
                              ? 'text/csv;charset=utf-8'
                              : 'application/json',
                        },
                      ),
                    )
                  }
                >
                  <Download size={14} />
                  {format.toUpperCase()}
                </Button>
              ))}
            </div>
          }
        >
          <p role="status" dir="ltr">
            {batch.rows.length.toLocaleString()} /{' '}
            {batch.total.toLocaleString()}
          </p>
          <Suspense
            fallback={<LoaderCircle size={16} className="animate-spin" />}
          >
            <BatchTable rows={batch.rows} />
          </Suspense>
        </Panel>
      )}
      <AdSlot placement="results" locale={locale} />
      <div className="vision-metrics">
        {[
          [
            t(source === 'image' ? 'total' : 'frameTotal'),
            result ? visible.length : '—',
          ],
          [t('classes'), result ? groups.length : '—'],
          ...(source !== 'image'
            ? [
                [
                  t('trackedTotal'),
                  result || history.length ? filteredHistory.length : '—',
                ],
              ]
            : []),
          ...(result?.targetCategory
            ? [[t('targetCategory'), result.targetCategory]]
            : []),
          ...(source === 'image' && result?.model
            ? [[t('model'), detectorSpec(result.model).label]]
            : []),
          ...(source === 'image' && result?.tiles
            ? [
                [
                  t('scanPasses'),
                  result.tiles + (result.labelReview?.passes ?? 0),
                ],
              ]
            : []),
          ...(result?.labelReview?.status === 'complete'
            ? [
                [
                  t('labelMatches'),
                  `${labelReviewSummary(visible).matched}/${visible.length}`,
                ],
                [
                  t('labelDisagreements'),
                  labelReviewSummary(visible).disagreements,
                ],
                [
                  t('referenceUsed'),
                  labelReviewSummary(visible).referenceLabels,
                ],
              ]
            : result?.labelReview?.status === 'unavailable'
              ? [[t('referenceLabels'), t('labelReviewUnavailable')]]
              : []),
          ...(result
            ? [
                [
                  t('device'),
                  `${result.backend} · ${result.execution === 'worker' ? 'Worker' : 'Main'}`,
                ],
              ]
            : []),
          [t('latency'), result ? `${result.inferenceMs.toFixed(0)} ms` : '—'],
        ].map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong dir="ltr">{value}</strong>
          </div>
        ))}
      </div>
      <Panel
        className="vision-results"
        title={t('results')}
        actions={
          view === 'current' ? (
            <div className="vision-actions">
              <Button
                variant="outline"
                size="sm"
                disabled={!result}
                onClick={() => void copyResults()}
              >
                {t(copied ? 'copiedResults' : 'copyResults')}
              </Button>
              {['json', 'csv', 'png'].map((kind) => (
                <Button
                  key={kind}
                  variant="outline"
                  size="sm"
                  disabled={!result}
                  onClick={() => exportData(kind)}
                  aria-label={`${t('export')} ${kind.toUpperCase()}`}
                >
                  <Download size={14} />
                  {kind.toUpperCase()}
                </Button>
              ))}
            </div>
          ) : undefined
        }
      >
        <SegmentedControl
          value={view}
          onChange={setView}
          label={t('results')}
          options={[
            { value: 'current', label: t('currentFrame') },
            { value: 'history', label: t('history') },
            { value: 'archive', label: t('savedHistory') },
          ]}
        />
        {view === 'current' && source === 'image' && result && (
          <div className="vision-toolbar">
            <SelectField
              label={t('annotationFormat')}
              value={datasetFormat}
              onChange={(v) => setDatasetFormat(v as DatasetFormat)}
              options={[
                { value: 'coco', label: 'COCO JSON' },
                { value: 'yolo', label: 'YOLO TXT + classes.txt (ZIP)' },
                { value: 'voc', label: 'Pascal VOC XML' },
                { value: 'labelme', label: 'LabelMe JSON' },
                { value: 'svg', label: 'SVG' },
              ]}
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => void exportDataset()}
            >
              <Download size={14} />
              {t('export')}
            </Button>
          </div>
        )}
        {view === 'archive' ? (
          <Suspense
            fallback={
              <div className="vision-empty">
                <LoaderCircle className="animate-spin" size={16} />
              </div>
            }
          >
            <ArchiveHistory
              mode={mode}
              activeId={journal.current?.session.id}
            />
          </Suspense>
        ) : view === 'history' ? (
          <>
            <div className="vision-actions">
              <Button
                variant="outline"
                size="sm"
                disabled={!history.length}
                onClick={() => exportHistory('json')}
              >
                <Download size={14} />
                JSON
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!history.length}
                onClick={() => exportHistory('csv')}
              >
                <Download size={14} />
                CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={busy || running || framePending || !history.length}
                onClick={resetHistory}
              >
                <Trash2 size={14} />
                {t('clearHistory')}
              </Button>
            </div>
            <Suspense
              fallback={
                <div className="vision-empty">
                  <LoaderCircle className="animate-spin" size={16} />
                </div>
              }
            >
              <HistoryTable
                rows={filteredHistory}
                selected={selectedTrack}
                onSelect={setSelectedTrack}
                observations={observations}
                mode={mode}
              />
            </Suspense>
          </>
        ) : result ? (
          <Suspense
            fallback={
              <div className="vision-empty">
                <LoaderCircle className="animate-spin" size={16} />
              </div>
            }
          >
            <ResultsTable mode={mode} groups={groups} detections={visible} />
          </Suspense>
        ) : (
          <div className="vision-empty">—</div>
        )}
      </Panel>
      <ToolGuide locale={locale} page={page} />
      <AdSlot placement="footer" locale={locale} />
      <FooterLinks locale={locale} page={page} />
    </div>
  );
}
