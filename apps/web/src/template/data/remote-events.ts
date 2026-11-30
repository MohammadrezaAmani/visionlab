import { remoteEndpoint } from './http-page-source.ts';
export type RemoteEventStatus =
  'connecting' | 'connected' | 'reconnecting' | 'closed';
// SSE invalidation consumes only notification signals, never MessageEvent payloads.
// Keep the adapter contract independent of EventSource-specific overloads.
type InvalidationEvent = 'open' | 'error' | 'invalidate';
export type EventConnection = {
  readonly readyState: number;
  addEventListener(type: InvalidationEvent, listener: () => void): void;
  removeEventListener(type: InvalidationEvent, listener: () => void): void;
  close(): void;
};
/** Invalidation-only SSE contract. Events are hints; authoritative data is fetched again.
 * Coalesce bursts, and reconcile after reconnect in case events were missed. */
export function subscribeRemoteInvalidation(
  url: string,
  options: {
    onInvalidate: () => void;
    onStatus: (status: RemoteEventStatus) => void;
    coalesceMs?: number;
    connect?: (url: string) => EventConnection;
  },
) {
  const endpoint = remoteEndpoint(url),
    delay = options.coalesceMs ?? 250;
  if (!Number.isFinite(delay) || delay < 0)
    throw new Error('Invalid event coalescing interval');
  const source = (
    options.connect ??
    ((url) => new EventSource(url, { withCredentials: false }))
  )(endpoint);
  let closed = false,
    opened = false,
    timer: ReturnType<typeof setTimeout> | undefined;
  const status = (value: RemoteEventStatus) => {
    if (!closed) options.onStatus(value);
  };
  function invalidate() {
    if (closed || timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      if (!closed) options.onInvalidate();
    }, delay);
  }
  function open() {
    if (opened) invalidate();
    opened = true;
    status('connected');
  }
  function error() {
    status(source.readyState === 2 ? 'closed' : 'reconnecting');
  }
  source.addEventListener('open', open);
  source.addEventListener('error', error);
  source.addEventListener('invalidate', invalidate);
  status(source.readyState === 1 ? 'connected' : 'connecting');
  if (source.readyState === 1) opened = true;
  return () => {
    if (closed) return;
    closed = true;
    if (timer !== undefined) clearTimeout(timer);
    source.removeEventListener('open', open);
    source.removeEventListener('error', error);
    source.removeEventListener('invalidate', invalidate);
    source.close();
  };
}

export function remoteWebSocketEndpoint(value: string) {
  const url = new URL(value.trim());
  if (
    !['ws:', 'wss:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.hash
  )
    throw new Error(
      'Use an absolute WS(S) endpoint without credentials or fragment',
    );
  return url.href;
}
type SocketConnection = Pick<
  WebSocket,
  'addEventListener' | 'removeEventListener' | 'close' | 'readyState'
>;
/** Invalidation-only WebSocket protocol: text frames {"type":"invalidate"}.
 * Reconnect transient closures with bounded backoff; never apply unsolicited row patches. */
export function subscribeRemoteSocket(
  url: string,
  options: {
    onInvalidate: () => void;
    onStatus: (status: RemoteEventStatus) => void;
    coalesceMs?: number;
    retryBaseMs?: number;
    retryMaxMs?: number;
    connect?: (url: string) => SocketConnection;
  },
) {
  const endpoint = remoteWebSocketEndpoint(url),
    delay = options.coalesceMs ?? 250,
    base = options.retryBaseMs ?? 1000,
    max = options.retryMaxMs ?? 30000;
  if (
    ![delay, base, max].every((n) => Number.isFinite(n) && n >= 0) ||
    max < base
  )
    throw new Error('Invalid WebSocket timing policy');
  let stopped = false,
    opened = false,
    attempt = 0,
    connection: SocketConnection | undefined,
    detach: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined,
    retry: ReturnType<typeof setTimeout> | undefined;
  function invalidate() {
    if (stopped || timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      if (!stopped) options.onInvalidate();
    }, delay);
  }
  function schedule() {
    if (stopped || retry !== undefined) return;
    options.onStatus('reconnecting');
    const wait = Math.min(max, base * 2 ** Math.min(attempt++, 30));
    retry = setTimeout(() => {
      retry = undefined;
      start();
    }, wait);
  }
  function start() {
    if (stopped) return;
    let socket: SocketConnection;
    try {
      socket = (options.connect ?? ((url) => new WebSocket(url)))(endpoint);
    } catch {
      schedule();
      return;
    }
    connection = socket;
    const current = () => !stopped && connection === socket;
    function open() {
      if (!current()) return;
      if (opened || attempt > 0) invalidate();
      attempt = 0;
      opened = true;
      options.onStatus('connected');
    }
    function message(event: Event) {
      if (!current()) return;
      const data = (event as MessageEvent).data;
      if (typeof data !== 'string') return;
      try {
        const frame: unknown = JSON.parse(data);
        if (
          frame &&
          typeof frame === 'object' &&
          Object.hasOwn(frame, 'type') &&
          (frame as { type: unknown }).type === 'invalidate'
        )
          invalidate();
      } catch {
        /* Ignore malformed/unrelated frames. */
      }
    }
    function close(event: Event) {
      if (!current()) return;
      detach?.();
      connection = undefined;
      const code = (event as CloseEvent).code;
      if ([1000, 1002, 1003, 1007, 1008].includes(code)) {
        options.onStatus('closed');
        return;
      }
      schedule();
    }
    socket.addEventListener('open', open);
    socket.addEventListener('message', message);
    socket.addEventListener('close', close);
    detach = () => {
      socket.removeEventListener('open', open);
      socket.removeEventListener('message', message);
      socket.removeEventListener('close', close);
      detach = undefined;
    };
    if (socket.readyState === 1) open();
    else if (socket.readyState === 3) {
      detach();
      connection = undefined;
      schedule();
    }
  }
  options.onStatus('connecting');
  start();
  return () => {
    if (stopped) return;
    stopped = true;
    if (timer !== undefined) clearTimeout(timer);
    if (retry !== undefined) clearTimeout(retry);
    detach?.();
    if (connection && connection.readyState < 2) connection.close();
    connection = undefined;
  };
}
