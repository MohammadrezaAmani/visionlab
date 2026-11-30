import { useEffect, useMemo, useState } from 'react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Checkbox } from '../ui/checkbox';
import { SelectField } from '../ui/SelectField';
import { DataTable, type TableColumn, type TableQuery } from './DataTable';
import { useRemoteTable } from './useRemoteTable';
import {
  createHttpPageLoader,
  parseRemoteRecord,
  remoteCellText,
  remoteEndpoint,
  remoteFieldIds,
  retryRemoteHttp,
  type RemoteRecord,
} from './http-page-source';
import {
  subscribeRemoteInvalidation,
  subscribeRemoteSocket,
  remoteWebSocketEndpoint,
  type RemoteEventStatus,
} from './remote-events';
import { RemoteMutationDialog, type RemoteEdit } from './RemoteMutationDialog';
import {
  createMutationClient,
  optimisticRows,
  recordVersion,
  validateMutationPolicy,
  type MutationPolicy,
  type VersionedMutation,
} from './remote-mutations';
import './remote-lab.css';

type Connection = {
  url: string;
  fields: string[];
  facetFields: string[];
  cursor: boolean;
  snapshotExport: boolean;
  advanced: boolean;
  eventsUrl?: string;
  socketUrl?: string;
  mutation?: { url: string; policy: MutationPolicy };
};
const getRowId = (row: RemoteRecord) => row.id;
function ConnectedTable({
  connection,
  locale,
  disconnect,
}: {
  connection: Connection;
  locale: string;
  disconnect: () => void;
}) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const load = useMemo(
    () =>
      createHttpPageLoader<RemoteRecord, TableQuery>(connection.url, {
        parseRow: parseRemoteRecord,
        getRowId,
        cursor: connection.cursor,
      }),
    [connection],
  );
  const [edit, setEdit] = useState<RemoteEdit | null>(null),
    [pending, setPending] = useState<VersionedMutation>(),
    [mutationNotice, setMutationNotice] = useState('');
  const mutationClient = useMemo(
    () =>
      connection.mutation
        ? createMutationClient(
            connection.mutation.url,
            connection.mutation.policy,
          )
        : undefined,
    [connection],
  );
  const columns = useMemo<TableColumn<RemoteRecord>[]>(
    () =>
      connection.fields.map<TableColumn<RemoteRecord>>((id) => ({
        id,
        header: id,
        accessorFn: (row) => remoteCellText(row, id),
        cell: (ctx) => {
          const row = ctx.row.original;
          return remoteCellText(
            connection.mutation
              ? optimisticRows([row], pending, connection.mutation.policy)[0]!
              : row,
            id,
          );
        },
        meta: {
          label: id,
          filter: connection.facetFields.includes(id) ? 'set' : 'text',
        },
      })),
    [connection, pending],
  );
  const { data, remote, refresh } = useRemoteTable(load, {
    cursor: connection.cursor,
    ttlMs: 30000,
    maxEntries: 8,
    retries: 1,
    shouldRetry: retryRemoteHttp,
    prefetchNextPage: true,
    supportsAdvancedFilters: connection.advanced,
    requireExportSnapshot: true,
    exportGetRowId: connection.snapshotExport ? getRowId : undefined,
  });
  const [live, setLive] = useState<RemoteEventStatus>('connecting'),
    [liveError, setLiveError] = useState('');
  useEffect(() => {
    try {
      const options = { onInvalidate: refresh, onStatus: setLive };
      if (connection.socketUrl)
        return subscribeRemoteSocket(connection.socketUrl, options);
      if (connection.eventsUrl)
        return subscribeRemoteInvalidation(connection.eventsUrl, options);
    } catch (e) {
      setLiveError(String(e));
    }
  }, [connection.eventsUrl, connection.socketUrl, refresh]);
  const liveLabel: Record<RemoteEventStatus, string> = {
    connecting: t('در حال اتصال رویدادها', 'Connecting events'),
    connected: t('رویدادهای زنده متصل', 'Live events connected'),
    reconnecting: t('در حال اتصال مجدد', 'Reconnecting events'),
    closed: t('اتصال رویداد بسته شده', 'Event connection closed'),
  };
  function editable(row: RemoteRecord) {
    try {
      if (!connection.mutation) return false;
      recordVersion(row, connection.mutation.policy);
      return true;
    } catch {
      return false;
    }
  }
  return (
    <section className="tpl-section">
      {mutationNotice && <p role="status">{mutationNotice}</p>}
      {pending && (
        <p role="status">
          {t(
            'تغییر در انتظار تأیید سرور است؛ پیش‌نمایش مقدار جدید هنوز ثبت نشده است.',
            'Pending server confirmation; the displayed draft is not yet committed.',
          )}
        </p>
      )}
      {(connection.eventsUrl || connection.socketUrl) && (
        <p role="status">{liveError || liveLabel[live]}</p>
      )}
      <div className="tpl-row ds-remote-toolbar">
        <strong>{t('آدرس تنظیم‌شده', 'Configured endpoint')}</strong>
        <span dir="ltr" className="ds-remote-address">
          {connection.url}
        </span>
        <Button type="button" variant="outline" onClick={refresh}>
          {t('بازخوانی', 'Refresh')}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!!pending}
          onClick={disconnect}
        >
          {t('قطع اتصال', 'Disconnect')}
        </Button>
      </div>
      <DataTable
        data={data}
        columns={columns}
        getRowId={getRowId}
        remote={remote}
        locale={locale}
        virtual
        rowPinning={false}
        rowActions={
          connection.mutation
            ? (row) => [
                ...(connection.mutation!.policy.editableFields.length
                  ? [
                      {
                        id: 'remote-edit',
                        label: t('ویرایش', 'Edit'),
                        disabled: !!edit || !editable(row),
                        onRun: () => {
                          setMutationNotice('');
                          setEdit({
                            row: structuredClone(row),
                            operation: 'update',
                          });
                        },
                      },
                    ]
                  : []),
                ...(connection.mutation!.policy.allowDelete
                  ? [
                      {
                        id: 'remote-delete',
                        label: t('حذف', 'Delete'),
                        disabled: !!edit || !editable(row),
                        onRun: () => {
                          setMutationNotice('');
                          setEdit({
                            row: structuredClone(row),
                            operation: 'delete',
                          });
                        },
                      },
                    ]
                  : []),
              ]
            : undefined
        }
      />
      {edit && connection.mutation && mutationClient && (
        <RemoteMutationDialog
          edit={edit}
          policy={connection.mutation.policy}
          run={mutationClient}
          locale={locale}
          onClose={() => setEdit(null)}
          onPending={setPending}
          onReconcile={refresh}
          onCommitted={() =>
            setMutationNotice(
              t(
                'سرور ثبت عملیات را تأیید کرد؛ جدول در حال بازخوانی است.',
                'Server confirmed the operation; table reconciliation requested.',
              ),
            )
          }
        />
      )}
    </section>
  );
}
export function RemoteTableLab({ locale = 'en' }: { locale?: string }) {
  const t = (fa: string, en: string) => (locale.startsWith('fa') ? fa : en);
  const [endpoint, setEndpoint] = useState(''),
    [fields, setFields] = useState('id'),
    [eventsUrl, setEventsUrl] = useState(''),
    [facetFields, setFacetFields] = useState(''),
    [cursor, setCursor] = useState(false),
    [advanced, setAdvanced] = useState(false),
    [snapshotExport, setSnapshotExport] = useState(false),
    [connection, setConnection] = useState<Connection | null>(null),
    [error, setError] = useState('');
  const [socketUrl, setSocketUrl] = useState('');
  const [mutationUrl, setMutationUrl] = useState(''),
    [versionField, setVersionField] = useState('version'),
    [editableFields, setEditableFields] = useState(''),
    [allowDelete, setAllowDelete] = useState(false);
  if (connection)
    return (
      <ConnectedTable
        connection={connection}
        locale={locale}
        disconnect={() => setConnection(null)}
      />
    );
  return (
    <section className="tpl-section ds-remote-lab">
      <header>
        <h2>{t('اتصال به داده‌های سرور', 'Remote data connection')}</h2>
        <p>
          {t(
            'یک API واقعی مطابق قرارداد زیر وارد کنید. هیچ رکورد نمونه یا درخواست خودکاری وجود ندارد.',
            'Enter a real API implementing the protocol below. No sample records or automatic requests are used.',
          )}
        </p>
      </header>
      <form
        className="ds-remote-form"
        onSubmit={(e) => {
          e.preventDefault();
          try {
            const columnIds = remoteFieldIds(fields),
              facets = facetFields.trim() ? remoteFieldIds(facetFields) : [];
            if (facets.some((id) => !columnIds.includes(id)))
              throw new Error(
                t(
                  'ستون Facet باید در فهرست ستون‌ها باشد',
                  'Facet columns must be listed as columns',
                ),
              );
            if (eventsUrl.trim() && socketUrl.trim())
              throw new Error(
                t(
                  'فقط یکی از SSE و WebSocket را انتخاب کنید',
                  'Choose either SSE or WebSocket',
                ),
              );
            const mutation = mutationUrl.trim()
              ? {
                  url: remoteEndpoint(mutationUrl),
                  policy: validateMutationPolicy({
                    versionField: versionField.trim(),
                    editableFields: editableFields.trim()
                      ? remoteFieldIds(editableFields)
                      : [],
                    allowDelete,
                  }),
                }
              : undefined;
            if (
              mutation?.policy.editableFields.some(
                (id) => !columnIds.includes(id),
              )
            )
              throw new Error(
                t(
                  'فیلدهای قابل ویرایش باید در ستون‌ها باشند',
                  'Editable fields must be listed as columns',
                ),
              );
            setConnection({
              url: remoteEndpoint(endpoint),
              fields: columnIds,
              facetFields: facets,
              cursor,
              snapshotExport,
              advanced,
              eventsUrl: eventsUrl.trim()
                ? remoteEndpoint(eventsUrl)
                : undefined,
              socketUrl: socketUrl.trim()
                ? remoteWebSocketEndpoint(socketUrl)
                : undefined,
              mutation,
            });
            setError('');
          } catch (e) {
            setError(String(e));
          }
        }}
      >
        <label>
          {t('آدرس API', 'API endpoint')}
          <Input
            required
            dir="ltr"
            value={endpoint}
            onChange={(e) => setEndpoint(e.target.value)}
            placeholder="https://…/query"
          />
        </label>
        <label>
          {t('آدرس SSE (اختیاری)', 'SSE endpoint (optional)')}
          <Input
            dir="ltr"
            value={eventsUrl}
            onChange={(e) => setEventsUrl(e.target.value)}
            placeholder="https://…/events"
          />
        </label>
        <label>
          {t('آدرس WebSocket (اختیاری)', 'WebSocket endpoint (optional)')}
          <Input
            dir="ltr"
            value={socketUrl}
            onChange={(e) => setSocketUrl(e.target.value)}
            placeholder="wss://…/events"
          />
        </label>
        {socketUrl.trim() && (
          <p>
            {t(
              'فقط به سرور مورد اعتماد متصل شوید. مرورگر ممکن است کوکی‌های همان دامنه را هنگام اتصال WebSocket ارسال کند.',
              'Connect only to a trusted server. Browser cookie policies may send cookies during the WebSocket handshake.',
            )}
          </p>
        )}
        <label>
          {t(
            'کلید ستون‌ها (جداشده با ویرگول)',
            'Column keys (comma-separated)',
          )}
          <Input
            required
            dir="ltr"
            value={fields}
            onChange={(e) => setFields(e.target.value)}
          />
        </label>
        <label>
          {t('ستون‌های Facet (اختیاری)', 'Facet columns (optional)')}
          <Input
            dir="ltr"
            value={facetFields}
            onChange={(e) => setFacetFields(e.target.value)}
            placeholder="status,category"
          />
        </label>
        <label>
          {t('نوع صفحه‌بندی', 'Pagination')}
          <SelectField
            label={t('نوع صفحه‌بندی', 'Pagination')}
            value={cursor ? 'cursor' : 'offset'}
            onChange={(v) => setCursor(v === 'cursor')}
            options={[
              { value: 'offset', label: 'Offset' },
              { value: 'cursor', label: 'Cursor' },
            ]}
          />
        </label>
        <label className="tpl-row">
          <Checkbox
            checked={advanced}
            onCheckedChange={(v) => setAdvanced(v === true)}
          />
          {t(
            'سرور قرارداد فیلتر پیشرفته را اجرا می‌کند',
            'Server implements advanced filters',
          )}
        </label>
        <label className="tpl-row">
          <Checkbox
            checked={snapshotExport}
            onCheckedChange={(v) => setSnapshotExport(v === true)}
          />
          {t(
            'سرور Snapshot پایدار برای خروجی ارائه می‌کند',
            'Server provides stable snapshots for export',
          )}
        </label>
        <label>
          {t('آدرس ثبت تغییرات (اختیاری)', 'Mutation endpoint (optional)')}
          <Input
            dir="ltr"
            value={mutationUrl}
            onChange={(e) => setMutationUrl(e.target.value)}
            placeholder="https://…/mutate"
          />
        </label>
        {mutationUrl.trim() && (
          <>
            <label>
              {t('کلید نسخه رکورد', 'Record version field')}
              <Input
                dir="ltr"
                value={versionField}
                onChange={(e) => setVersionField(e.target.value)}
              />
            </label>
            <label>
              {t('کلید فیلدهای قابل ویرایش', 'Editable field keys')}
              <Input
                dir="ltr"
                value={editableFields}
                onChange={(e) => setEditableFields(e.target.value)}
              />
            </label>
            <label className="tpl-row">
              <Checkbox
                checked={allowDelete}
                onCheckedChange={(v) => setAllowDelete(v === true)}
              />
              {t('اجازه ارسال درخواست حذف', 'Enable deletion requests')}
            </label>
            <p>
              {t(
                'سرور باید قرارداد نسخه، شناسه درخواست یکتا و ثبت اتمیک تغییرات را رعایت کند.',
                'Server must implement version checks, unique request IDs and atomic writes.',
              )}
            </p>
          </>
        )}
        {error && (
          <p role="alert" className="tpl-error">
            {error}
          </p>
        )}
        <Button type="submit">
          {t('اتصال و دریافت داده', 'Connect and load')}
        </Button>
      </form>
      <p>
        {t(
          'درخواست POST به آدرس انتخاب‌شده ارسال می‌شود. سرور باید CORS و قواعد جست‌وجو، فیلتر و مرتب‌سازی را پیاده کند. اطلاعات ورود خودکار ارسال نمی‌شود.',
          'POST requests go to the selected URL. The server must implement CORS, search, filters and sorting. No automatic credentials are sent.',
        )}
      </p>
      <pre dir="ltr">
        {JSON.stringify(
          {
            query: {
              search: '',
              sorting: [],
              filters: [],
              pagination: { pageIndex: 0, pageSize: 25 },
            },
            cursor: 'optional cursor',
            snapshot: 'optional snapshot',
          },
          null,
          2,
        )}
      </pre>
      <p>
        {t(
          'برای داده زنده، سرور باید جریان SSE با رویداد نام‌دار invalidate ارسال کند. پس از قطع و اتصال مجدد، داده دوباره خوانده می‌شود.',
          'For live data, the SSE server must emit named invalidate events. Data is refetched on reconnection.',
        )}
      </p>
      <p>
        {t(
          'WebSocket باید پیام متنی JSON با type="invalidate" ارسال کند؛ سایر پیام‌ها رکوردها را تغییر نمی‌دهند.',
          'WebSocket must send JSON text messages with type="invalidate"; other messages never modify records.',
        )}
      </p>
      <p>
        {t(
          'پاسخ: rows (با شناسه رشته‌ای id)، total برای Offset، nextCursor در صورت وجود صفحه بعد، facets برای شمارش گزینه‌ها، و snapshot برای خروجی پایدار.',
          'Response: rows (each with a string id), total for offset, nextCursor if another cursor page exists, facets for option counts, and snapshot for consistent export.',
        )}
      </p>
    </section>
  );
}
