import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMovieDetail } from "../lib/letterboxd/movie-details";
import {
    normalizeSlug,
    selectNextPage,
    selectPosters,
} from "../lib/letterboxd/util";
import { parseHtml } from "../lib/scraper";

test("normalizes slugs", () => {
    assert.equal(normalizeSlug("//a/b//"), "/a/b/");
    assert.equal(normalizeSlug("a"), "/a/");
});

test("parses posters", () => {
    const page = parseHtml(`
        <ul><li class="posteritem"><div class="react-component"
            data-component-class="LazyPoster"
            data-item-name="Fast &amp; Furious (2009)"
            data-target-link="/film/fast-furious/"></div></li></ul>`);
    assert.deepEqual(selectPosters(page), [
        { slug: "/film/fast-furious/", title: "Fast & Furious (2009)" },
    ]);
});

test("parses movie details", () => {
    const page = parseHtml(`
        <h1 class="headline-1"><span>Alien</span></h1>
        <a href="/films/year/1979/">1979</a>
        <a href="http://www.imdb.com/title/tt0078748/maindetails" data-track-action="IMDb">IMDb</a>
        <a href="https://www.themoviedb.org/movie/348/" data-track-action="TMDB">TMDB</a>`);
    assert.deepEqual(parseMovieDetail("/film/alien/", page), {
        slug: "/film/alien/",
        name: "Alien",
        published: "1979",
        imdb: "tt0078748",
        tmdb: "348",
    });
});

test("only paginates forward", () => {
    const page = parseHtml(
        `<div class="paginate-nextprev"><a class="next" href="/a/page/3/">Older</a></div>`
    );
    assert.equal(selectNextPage(page, 2), 3);
    assert.equal(selectNextPage(page, 3), null);
    assert.equal(selectNextPage(parseHtml(""), 1), null);
});
