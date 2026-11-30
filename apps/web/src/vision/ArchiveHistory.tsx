import { useEffect, useState, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Trash2, RefreshCw } from 'lucide-react';
import { Button } from '@/template/ui/Button';
import { SelectField } from '@/template/ui/SelectField';
import { useConfirm } from '@/template/ui/ConfirmProvider';
import {
  listHistory,
  readHistory,
  deleteHistory,
  type HistorySession,
} from './history-store';
import { saveLocalBlob } from '@/lib/desktop';
import { ObjectHistory, historyCSV } from './tracking';
import HistoryTable from './HistoryTable';
export default function ArchiveHistory({
  mode,
  activeId,
}: {
  mode: 'counter' | 'detection';
  activeId?: string;
}) {
  const { t, i18n } = useTranslation(),
    confirm = useConfirm(),
    [sessions, setSessions] = useState<HistorySession[]>([]),
    [selected, setSelected] = useState(''),
    [track, setTrack] = useState(''),
    [history, setHistory] = useState<ObjectHistory | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0),
    [observations, setObservations] = useState<
      import('./tracking').Observation[]
    >([]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    let cancelled = false;
    setError('');
    void listHistory()
      .then((rows) => {
        if (!cancelled) {
          const available = rows.filter((r) => r.id !== activeId);
          setSessions(available);
          setSelected((v) =>
            available.some((r) => r.id === v) ? v : (available[0]?.id ?? ''),
          );
        }
      })
      .catch((e) => {
        if (!cancelled) setError(String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [revision, activeId]);
  useEffect(() => {
    const controller = new AbortController();
    setHistory(null);
    setTrack('');
    if (!selected) {
      setBusy(false);
      return;
    }
    setBusy(true);
    void readHistory(selected, 'none', controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setHistory(value);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(String(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [selected, revision]);
  const selectedSession = sessions.find((r) => r.id === selected);
  const rows = useMemo(
    () =>
      history
        ?.summaries()
        .filter(
          (r) =>
            r.origin !== undefined ||
            r.peakScore >= (selectedSession?.imageThreshold ?? 0),
        ) ?? [],
    [history, selectedSession],
  );
  useEffect(() => {
    const controller = new AbortController();
    setObservations([]);
    if (selected && track)
      void readHistory(selected, { track }, controller.signal)
        .then((h) => {
          if (!controller.signal.aborted)
            setObservations(h.observations(track));
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(String(e));
        });
    return () => controller.abort();
  }, [selected, track, revision]);
  async function remove() {
    const id = selected;
    if (
      !id ||
      id === activeId ||
      !(await confirm({
        title: t('deleteSession'),
        description: t('deleteSessionConfirm'),
        destructive: true,
      }))
    )
      return;
    try {
      await deleteHistory(id);
      if (mounted.current) {
        setSelected('');
        setRevision((v) => v + 1);
      }
    } catch (e) {
      if (mounted.current) setError(String(e));
    }
  }
  async function save(kind: 'json' | 'csv') {
    if (!history || !selectedSession) return;
    setBusy(true);
    try {
      const content =
        kind === 'json'
          ? JSON.stringify(
              {
                session: selectedSession,
                tracks: (await readHistory(selectedSession.id))
                  .export()
                  .filter(
                    (r) =>
                      r.origin !== undefined ||
                      r.peakScore >= (selectedSession.imageThreshold ?? 0),
                  ),
              },
              null,
              2,
            )
          : historyCSV(rows);
      await saveLocalBlob(
        `object-history-${selectedSession.id}.${kind}`,
        new Blob([content], {
          type: kind === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
        }),
      );
    } catch (e) {
      if (mounted.current) setError(String(e));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <>
      <div className="vision-toolbar">
        <SelectField
          label={t('selectSession')}
          value={selected}
          options={[
            { value: '', label: t('selectSession') },
            ...sessions.map((r) => ({
              value: r.id,
              label: `${r.name} · ${new Date(r.created).toLocaleString(i18n.language)}`,
            })),
          ]}
          onChange={setSelected}
        />
        <div className="vision-actions">
          <Button
            variant="outline"
            size="icon"
            aria-label={t('update')}
            onClick={() => setRevision((v) => v + 1)}
          >
            <RefreshCw size={15} />
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!history || busy}
            onClick={() => save('json')}
          >
            <Download size={14} />
            JSON
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!history || busy}
            onClick={() => save('csv')}
          >
            <Download size={14} />
            CSV
          </Button>
          <Button
            variant="outline"
            size="icon"
            disabled={!selected || busy}
            aria-label={t('deleteSession')}
            onClick={() => void remove()}
          >
            <Trash2 size={15} />
          </Button>
        </div>
      </div>
      {error && (
        <p className="vision-error" role="alert">
          {error}
        </p>
      )}
      {busy ? (
        <div className="vision-empty">{t('loading')}</div>
      ) : history ? (
        <HistoryTable
          rows={rows}
          selected={track}
          onSelect={setTrack}
          observations={observations}
          mode={mode}
        />
      ) : (
        <div className="vision-empty">{t('noHistory')}</div>
      )}
    </>
  );
}
