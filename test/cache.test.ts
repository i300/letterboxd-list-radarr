import assert from "node:assert/strict";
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
