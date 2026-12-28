import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { CacheStore } from "../lib/cache";

test("returns copies of cached values", () => {
    const cache = new CacheStore().namespace<string[]>("list", 60);
    cache.set("/a/", ["x"]);
    cache.get("/a/")!.push("y");
    assert.deepEqual(cache.get("/a/"), ["x"]);
    assert.equal(cache.get("/b/"), undefined);
});

test("keeps namespaces apart", () => {
    const store = new CacheStore();
    const lists = store.namespace<string[]>("list", 60);
    const movies = store.namespace<{ name: string }>("movie", 60);
    movies.set("/film/alien/", { name: "Alien" });
    lists.set("/film/alien/", []);
    assert.deepEqual(movies.get("/film/alien/"), { name: "Alien" });
});

test("expires entries", (t) => {
    t.mock.timers.enable({ apis: ["Date"] });
    const cache = new CacheStore().namespace<number>("n", 60);
    cache.set("a", 1);
    t.mock.timers.tick(59_999);
    assert.equal(cache.get("a"), 1);
    t.mock.timers.tick(1);
    assert.equal(cache.get("a"), undefined);
});

test("evicts the least recently used entries when full", () => {
    // Every entry is 4 characters: "n:a" + "1"
    const cache = new CacheStore(12).namespace<number>("n", 60);
    cache.set("a", 1);
    cache.set("b", 2);
    cache.set("c", 3);
    cache.set("a", 1);
    cache.get("b");
    cache.set("d", 4);
    assert.equal(cache.get("c"), undefined);
    assert.deepEqual(["a", "b", "d"].map(cache.get), [1, 2, 4]);
});

test("skips values larger than the whole cache", () => {
    const cache = new CacheStore(12).namespace<string>("n", 60);
    cache.set("a", "b");
    cache.set("c", "x".repeat(20));
    assert.equal(cache.get("c"), undefined);
    assert.equal(cache.get("a"), "b");
});

test("survives restarts", (t) => {
    const directory = mkdtempSync(join(tmpdir(), "cache-test-"));
    t.after(() => rmSync(directory, { recursive: true }));
    const file = join(directory, "cache.json");
    t.mock.timers.enable({ apis: ["Date"] });

    const before = new CacheStore();
    before.load(file);
    before.namespace<string>("n", 60).set("long", "a");
    before.namespace<string>("n", 60).set("short", "b", 10);
    before.save(file);
    assert.deepEqual(readdirSync(directory), ["cache.json"]);

    t.mock.timers.tick(30_000);
    const store = new CacheStore();
    store.load(file);
    const cache = store.namespace<string>("n", 60);
    assert.equal(cache.get("long"), "a");
    assert.equal(cache.get("short"), undefined);

    // Loading must not extend the lifetime
    t.mock.timers.tick(30_000);
    assert.equal(cache.get("long"), undefined);
});

test("ignores damaged or unwritable files", (t) => {
    const directory = mkdtempSync(join(tmpdir(), "cache-test-"));
    t.after(() => rmSync(directory, { recursive: true }));
    const file = join(directory, "cache.json");
    for (const content of ["", "{", "null", "{}", `{"version":1}`, `{"version":1,"entries":[["n:a","{",9e15]]}`]) {
        writeFileSync(file, content);
        const store = new CacheStore();
        store.load(file);
        const cache = store.namespace<number>("n", 60);
        assert.equal(cache.get("a"), undefined);
        cache.set("a", 1);
        store.save(join(directory, "missing", "cache.json"));
        assert.equal(cache.get("a"), 1);
    }
});
