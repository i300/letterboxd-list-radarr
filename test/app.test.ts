import assert from "node:assert/strict";
import { AddressInfo } from "node:net";
import { after, test } from "node:test";

process.env.PORT = "0";
process.env.HOST = "127.0.0.1";
process.env.LOG_LEVEL = "error";

const realFetch = globalThis.fetch;
const letterboxd: Record<string, () => Response> = {
    "/robots.txt": () => new Response(""),
};
const requests: string[] = [];
globalThis.fetch = async (url) => {
    const { pathname } = new URL(String(url));
    requests.push(pathname);
    return letterboxd[pathname]?.() ?? new Response(null, { status: 404 });
};

const film = (name: string, tmdb: number) => () =>
    new Response(`<h1 class="headline-1">${name}</h1>
        <a data-track-action="TMDB" href="https://www.themoviedb.org/movie/${tmdb}/"></a>`);
const list = (slugs: string[], next = "") => () =>
    new Response(
        slugs
            .map((s) => `<div data-component-class="LazyPoster" data-target-link="/film/${s}/"></div>`)
            .join("") +
            `<div class="paginate-nextprev"><a class="next" href="${next}"></a></div>`
    );
const unavailable = () =>
    new Response(null, { status: 429, headers: { "retry-after": "0" } });

// Loaded only now, as it starts listening right away.
const { server } = require("../index") as typeof import("../index");
after(() => {
    server.close();
    server.closeAllConnections();
});

const request = async (path: string) => {
    const { port } = server.address() as AddressInfo;
    const response = await realFetch(`http://127.0.0.1:${port}${path}`);
    return { status: response.status, movies: (await response.json()) as any[] };
};
const titles = (movies: any[]) => movies.map((movie) => movie.title).sort();

test("returns complete lists and skips deleted movies", async () => {
    letterboxd["/a/list/ok/page/1/"] = list(["one", "gone"], "/a/list/ok/page/2/");
    letterboxd["/a/list/ok/page/2/"] = list(["two"]);
    letterboxd["/film/one/"] = film("One", 1);
    letterboxd["/film/two/"] = film("Two", 2);
    const { status, movies } = await request("/a/list/ok/");
    assert.equal(status, 200);
    assert.deepEqual(titles(movies), ["One", "Two"]);
});

test("retries temporary errors", async () => {
    let attempts = 0;
    letterboxd["/a/list/retry/page/1/"] = list(["flaky"]);
    letterboxd["/film/flaky/"] = () =>
        ++attempts < 3 ? unavailable() : film("Flaky", 3)();
    const { movies } = await request("/a/list/retry/");
    assert.deepEqual(titles(movies), ["Flaky"]);
});

test("never passes an incomplete list off as complete", async () => {
    letterboxd["/film/down/"] = unavailable;

    // Nothing sent yet, so there is a proper status code
    letterboxd["/a/list/down/page/1/"] = list(["down"]);
    assert.equal((await request("/a/list/down/")).status, 502);

    // Already sent a movie, so the connection has to be aborted
    letterboxd["/a/list/partial/page/1/"] = list(["one", "down"]);
    await assert.rejects(request("/a/list/partial/"));

    // Page two exists, but is something else
    letterboxd["/a/list/pages/page/1/"] = list(["one"], "/a/list/pages/page/2/");
    letterboxd["/a/list/pages/page/2/"] = () => new Response("odd page");
    assert.equal((await request("/a/list/pages/")).status, 404);
});

test("doesn't cache pages which aren't movies", async () => {
    letterboxd["/a/list/odd/page/1/"] = list(["odd"]);
    letterboxd["/film/odd/"] = () => new Response("odd page");
    assert.equal((await request("/a/list/odd/")).status, 502);
    letterboxd["/film/odd/"] = film("Odd", 4);
    assert.deepEqual(titles((await request("/a/list/odd/")).movies), ["Odd"]);
});

test("checks movies without tmdb-id again after a day", async (t) => {
    letterboxd["/film/new/"] = () =>
        new Response(`<h1 class="headline-1">New</h1>`);
    letterboxd["/a/list/new/page/1/"] = list(["one", "new"]);
    assert.deepEqual(titles((await request("/a/list/new/")).movies), ["One"]);
    letterboxd["/film/new/"] = film("New", 5);
    t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
    t.mock.timers.tick(23 * 60 * 60 * 1000);
    assert.deepEqual(titles((await request("/a/list/new/")).movies), ["One"]);
    t.mock.timers.tick(2 * 60 * 60 * 1000);
    requests.length = 0;
    assert.deepEqual(titles((await request("/a/list/new/")).movies), ["New", "One"]);
    assert.ok(!requests.includes("/film/one/"));
});
