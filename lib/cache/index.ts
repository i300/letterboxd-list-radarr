import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { logger } from "../logger";

const log = logger.child({ module: "Cache" });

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
    /** Uses the TTL of the namespace, unless a different one is given. */
    set(key: string, value: T, ttlSeconds?: number): void;
}

interface Entry {
    json: string;
    expiresAt: number;
}

// In characters, which is 1-2 bytes each.
const DEFAULT_MAX_SIZE = 32 * 1024 * 1024;

const FILE_VERSION = 1;
const SAVE_INTERVAL = 5 * 60 * 1000;

export class CacheStore {
    // Maps iterate in insertion order, so the first key is always the least recently used.
    private entries = new Map<string, Entry>();
    private size = 0;
    private hasUnsavedChanges = false;

    constructor(private maxSize: number = DEFAULT_MAX_SIZE) {}

    /**
     * Keys are prefixed with the namespace, so different kinds of data
     * can never overwrite each other, even if they share a slug.
     */
    namespace<T>(name: string, defaultTtlSeconds: number): Cache<T> {
        return {
            get: (key) => {
                const json = this.read(`${name}:${key}`);
                return json === undefined ? undefined : JSON.parse(json);
            },
            set: (key, value, ttlSeconds = defaultTtlSeconds) =>
                this.write(
                    `${name}:${key}`,
                    JSON.stringify(value),
                    Date.now() + ttlSeconds * 1000
                ),
        };
    }

    /**
     * Restore entries from a file. The cache can always be rebuilt,
     * so a missing or damaged file only means that we start without them.
     */
    load(file: string): void {
        try {
            const { version, entries } = JSON.parse(readFileSync(file, "utf8"));
            if (version !== FILE_VERSION) {
                throw new Error(`Unknown version ${version}`);
            }
            for (const [key, json, expiresAt] of entries) {
                JSON.parse(json);
                if (expiresAt > Date.now()) {
                    this.write(key, json, expiresAt);
                }
            }
            log.info(`Loaded ${this.entries.size} entries from ${file}`);
        } catch (e: any) {
            if (e?.code !== "ENOENT") {
                log.warn(`Could not load ${file} - ${e?.message}`);
            }
        }
        this.hasUnsavedChanges = false;
    }

    save(file: string): void {
        if (!this.hasUnsavedChanges) {
            return;
        }
        const now = Date.now();
        const entries = [...this.entries]
            .filter(([, entry]) => entry.expiresAt > now)
            .map(([key, { json, expiresAt }]) => [key, json, expiresAt]);
        try {
            // Replace the file in one step, so it's never left half-written.
            writeFileSync(
                `${file}.tmp`,
                JSON.stringify({ version: FILE_VERSION, entries }),
                { mode: 0o600 }
            );
            renameSync(`${file}.tmp`, file);
            this.hasUnsavedChanges = false;
        } catch (e: any) {
            log.warn(`Could not save ${file} - ${e?.message}`);
        }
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

    private write(key: string, json: string, expiresAt: number): void {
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

        this.entries.set(key, { json, expiresAt });
        this.size += size;
        this.hasUnsavedChanges = true;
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

/**
 * Keep the cache in a file, so it survives restarts.
 * Returns a function to save it right away.
 */
export const persistCache = (file: string): (() => void) => {
    const save = () => store.save(file);
    store.load(file);
    setInterval(save, SAVE_INTERVAL).unref();
    return save;
};
