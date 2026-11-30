/** Idle sessions are exclusively owned by the cache until taken. Never put a busy graph here. */
export class IdleSessionCache<T extends { close(): void }> {
  private entries = new Map<
    string,
    { value: T; timer: ReturnType<typeof setTimeout> }
  >();
  private readonly idleMs: number;
  private readonly capacity: number;
  constructor(idleMs = 60_000, capacity = 1) {
    this.idleMs = idleMs;
    this.capacity = capacity;
    if (
      !Number.isFinite(idleMs) ||
      idleMs < 0 ||
      !Number.isSafeInteger(capacity) ||
      capacity < 0
    )
      throw new Error('Invalid session cache policy');
  }
  take(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return;
    clearTimeout(entry.timer);
    this.entries.delete(key);
    return entry.value;
  }
  put(key: string, value: T) {
    if (this.entries.get(key)?.value === value) return;
    this.evict(key);
    if (!this.capacity || !this.idleMs) {
      value.close();
      return;
    }
    while (this.entries.size >= this.capacity) {
      const first = this.entries.keys().next();
      if (first.done) break;
      this.evict(first.value);
    }
    const timer = setTimeout(() => this.evict(key), this.idleMs);
    this.entries.set(key, { value, timer });
  }
  evict(key: string) {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    clearTimeout(entry.timer);
    entry.value.close();
  }
  clear() {
    for (const key of this.entries.keys()) this.evict(key);
  }
}
