// Small in-memory cache with expiration, a size limit and "request coalescing":
// if 50 requests ask for the same missing key at once, only ONE call goes upstream.
export class TTLCache {
  constructor({ maxEntries = 500, now = () => Date.now() } = {}) {
    this.maxEntries = maxEntries;
    this.now = now;
    this.store = new Map(); // key -> { value, expiresAt }
    this.inflight = new Map(); // key -> Promise of a load that is running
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

    this.store.delete(key); // re-inserting moves the key to the end (newest)
    this.store.set(key, { value, expiresAt: this.now() + ttlMs });

    // Over the limit: drop the oldest entry (first key of the Map)
    while (this.store.size > this.maxEntries) {
      this.store.delete(this.store.keys().next().value);
    }
  }

  // Returns { value, hit }. `loader` only runs on a miss, and only once per key at a time.
  async wrap(key, ttlMs, loader) {
    const cached = this.get(key);
    if (cached !== undefined) return { value: cached, hit: true };

    let pending = this.inflight.get(key);
    if (!pending) {
      pending = loader()
        .then((value) => {
          this.set(key, value, ttlMs);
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
