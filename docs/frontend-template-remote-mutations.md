# Versioned remote mutations and WebSocket invalidation

## Consumer workflow

In Template Lab → Remote Data, configure the query endpoint as before. Optionally enter a separate mutation endpoint, the record-version field (default `version`), and a comma-separated allowlist of editable column keys. Enable delete explicitly if the server supports it. A read-only connection still has no mutation controls. Each editable record must contain a nonempty opaque string version; the ID and version cannot be edited. A row action opens a dialog containing the original revision. Select fields and enter JSON values (quoted strings, numbers, booleans, null, arrays, objects). Only selected, changed fields are sent.

The HTTP client sends POST JSON with credentials omitted, no automatic redirects, and no automatic write retries. Example request:

```json
{"operation":"update","requestId":"uuid","id":"record-1","version":"revision-7","changes":{"title":"New name","count":3}}
```

Success response:

```json
{"operation":"update","requestId":"uuid","row":{"id":"record-1","version":"revision-8","title":"New name","count":3}}
```

For delete, send the same identity/version/requestId with `operation: "delete"` and no changes. Success is `{"operation":"delete","requestId":"uuid","id":"record-1","deleted":true}`. The server must perform authorization, allowlist/type/business validation, compare-and-swap on the version in the same transaction as the write, and persist idempotency by request ID. A successful update must issue a different opaque revision token; token reuse invalidates the protocol. HTTP 409/412 indicate a revision conflict. HTTP 400/401/403/404/422 must be pre-commit rejections. Other errors, disconnects and invalid acknowledgements are treated as unknown outcomes, not evidence of rollback. Do not automatically retry writes. Reconcile via the authoritative query API; a read immediately after a transport failure does not prove that an in-flight write cannot commit later. A status endpoint for resolving uncertain requests is not provided. The host must implement CORS and, for authenticated use, supply credentials/headers via the exported client instead of the public lab.

Optimistic update is a presentation-only overlay restricted to the original revision. Sorting, export, queries and server facets still use authoritative records. No optimistic deletion is performed because the page membership and counts may change. Upon success, conflict or unknown outcome, the table invalidates cache and requests a fresh authoritative result. Rejections clear the overlay and leave the dialog open. Conflicts/unknown outcomes block another submission from the stale dialog. No production backend has been introduced; the integration requires a compatible API. Test-only HTTP fixtures exercise versioned update and delete.

## WebSocket

Specify either SSE or WebSocket in the lab. The WebSocket endpoint must be absolute `ws:` or `wss:`, without URL user info or fragments. Connect only to a trusted server; the browser may attach cookies under its policy. Send a text frame `{"type":"invalidate"}` to request a refetch. Unrelated/invalid frames are ignored; no frame directly mutates rows. Bursts are coalesced, transient closes reconnect with bounded exponential backoff, and reconnect requests reconciliation. Normal closure or protocol/policy rejection stops reconnect. Disposing the subscription cancels pending timers and detaches listeners. Unit tests use a controlled EventTarget transport; a real browser/production WebSocket handshake has not been verified.

## Verification boundaries

Model tests, HTTP transport fixture and strict compilation of standalone modules do not prove React interaction, production backend correctness or browser transport compatibility. No offline mutation queue, durable idempotency store, create/batch operations, remote aggregation/pivot or export jobs are implemented by this change. Spreadsheet is unchanged.
