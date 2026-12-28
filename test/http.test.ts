import assert from "node:assert/strict";
import { mock, test } from "node:test";
import get, { LETTERBOXD_ORIGIN, resolveUrl } from "../lib/http";

test("only resolves URLs on letterboxd.com", () => {
    assert.equal(
        resolveUrl("/film/alien/", LETTERBOXD_ORIGIN),
        "https://letterboxd.com/film/alien/"
    );
    for (const url of [
        "https://letterboxd.com@evil.test/",
        "https://user@letterboxd.com/",
        "https://letterboxd.com.evil.test/",
        "https://letterboxd.com:8443/",
        "http://letterboxd.com/",
        "//evil.test/",
        "file:///etc/passwd",
    ]) {
        assert.throws(() => resolveUrl(url, LETTERBOXD_ORIGIN), url);
    }
});

test("guards redirects, robots.txt and body size", async (t) => {
    const redirect = (location: string) =>
        new Response(null, { status: 302, headers: { location } });
    const pages: Record<string, () => Response> = {
        "/robots.txt": () => new Response("User-agent: *\nDisallow: /search/"),
        "/ok/": () => new Response("ok"),
        "/moved/": () => redirect("/ok/"),
        "/evil/": () => redirect("http://127.0.0.1/"),
        "/sneaky/": () => redirect("/search/"),
        "/loop/": () => redirect("/loop/"),
        "/huge/": () => new Response("x".repeat(11 * 1024 * 1024)),
    };
    const requested: string[] = [];
    mock.method(globalThis, "fetch", async (url: string) => {
        requested.push(url);
        const page = pages[new URL(url).pathname];
        return page ? page() : new Response(null, { status: 404 });
    });
    t.after(() => mock.restoreAll());

    const fetchPath = (path: string) => get(LETTERBOXD_ORIGIN + path);
    assert.equal(await fetchPath("/ok/"), "ok");
    assert.equal(await fetchPath("/moved/"), "ok");
    await assert.rejects(fetchPath("/evil/"), /outside of letterboxd/);
    await assert.rejects(fetchPath("/sneaky/"), /robots\.txt/);
    await assert.rejects(fetchPath("/x/../search/"), /robots\.txt/);
    await assert.rejects(fetchPath("/loop/"), /Too many redirects/);
    await assert.rejects(fetchPath("/huge/"), /too large/);
    await assert.rejects(fetchPath("/missing/"), /status code 404/);

    assert.ok(requested.every((url) => url.startsWith(LETTERBOXD_ORIGIN)));
    assert.ok(!requested.some((url) => url.includes("/search/")));
});
