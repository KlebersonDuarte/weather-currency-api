export class TTLCache {
  constructor({ maxEntries = 500, now = () => Date.now() } = {}) {
    this.maxEntries = maxEntries;
    this.now = now;
    this.store = new Map();
    this.inflight = new Map();
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) return undefined;

    if (entry.expiresAt <= this.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key, value, ttlMs) {
    if (ttlMs <= 0) return;

    this.store.delete(key);
    this.store.set(key, { value, expiresAt: this.now() + ttlMs });

    while (this.store.size > this.maxEntries) {
      this.store.delete(this.store.keys().next().value);
    }
  }

  async wrap(key, ttlMs, loader) {
    const cached = this.get(key);
    if (cached !== undefined) return { value: cached, hit: true };

    let pending = this.inflight.get(key);
    if (!pending) {
      pending = loader()
        .then((value) => {
          this.set(key, value, typeof ttlMs === "function" ? ttlMs(value) : ttlMs);
          return value;
        })
        .finally(() => this.inflight.delete(key));
      this.inflight.set(key, pending);
    }

    return { value: await pending, hit: false };
  }

  get size() {
    return this.store.size;
  }

  clear() {
    this.store.clear();
  }
}
