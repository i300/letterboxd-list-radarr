/**
 * In-process cache with a TTL per namespace and one shared size limit.
 * The least recently used entries are evicted once the limit is reached.
 *
 * Values are stored as JSON strings on purpose:
 * - scraped strings can be slices which keep the entire source page in memory,
 *   serializing detaches them from it
 * - callers always get their own copy, so they can't corrupt cached data
 * - the length gives us a cheap measure of how much we're storing
 */
export interface Cache<T> {
    get(key: string): T | undefined;
    set(key: string, value: T): void;
}

interface Entry {
    json: string;
    expiresAt: number;
}

// In characters, which is 1-2 bytes each.
const DEFAULT_MAX_SIZE = 32 * 1024 * 1024;

export class CacheStore {
    // Maps iterate in insertion order, so the first key is always the least recently used.
    private entries = new Map<string, Entry>();
    private size = 0;

    constructor(private maxSize: number = DEFAULT_MAX_SIZE) {}

    /**
     * Keys are prefixed with the namespace, so different kinds of data
     * can never overwrite each other, even if they share a slug.
     */
    namespace<T>(name: string, ttlSeconds: number): Cache<T> {
        return {
            get: (key) => {
                const json = this.read(`${name}:${key}`);
                return json === undefined ? undefined : JSON.parse(json);
            },
            set: (key, value) =>
                this.write(
                    `${name}:${key}`,
                    JSON.stringify(value),
                    ttlSeconds * 1000
                ),
        };
    }

    private read(key: string): string | undefined {
        const entry = this.entries.get(key);
        if (!entry) {
            return undefined;
        }
        if (entry.expiresAt <= Date.now()) {
            this.remove(key);
            return undefined;
        }
        // Re-insert to mark as recently used.
        this.entries.delete(key);
        this.entries.set(key, entry);
        return entry.json;
    }

    private write(key: string, json: string, ttl: number): void {
        this.remove(key);

        const size = key.length + json.length;
        if (size > this.maxSize) {
            return;
        }

        for (const oldestKey of this.entries.keys()) {
            if (this.size + size <= this.maxSize) {
                break;
            }
            this.remove(oldestKey);
        }

        this.entries.set(key, { json, expiresAt: Date.now() + ttl });
        this.size += size;
    }

    private remove(key: string): void {
        const entry = this.entries.get(key);
        if (entry) {
            this.entries.delete(key);
            this.size -= key.length + entry.json.length;
        }
    }
}

const store = new CacheStore();

export const createCache = <T>(name: string, ttlSeconds: number): Cache<T> =>
    store.namespace<T>(name, ttlSeconds);
