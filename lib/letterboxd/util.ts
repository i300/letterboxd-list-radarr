import get, { LETTERBOXD_ORIGIN } from "../http";
import {
    parseHtml,
    ScrapeContext,
    selectAttribute,
    selectElements,
} from "../scraper";

const LETTERBOXD_NEXT_PAGE_REGEX = /\/page\/(\d+)/;

const POSTER_SELECTOR =
    '.posteritem > .react-component, [data-component-class*="LazyPoster"], .poster-list [data-poster-url*="film"], .poster-grid [data-poster-url*="film"]';

export interface LetterboxdPoster {
    slug: string;
    title: string;
}

export const getFirstMatch = (regex: RegExp, value: string): string =>
    value.match(regex)?.[1] ?? "";

/**
 * Fetch and parse a page, given its path on letterboxd.com.
 */
export const getPage = async (path: string): Promise<ScrapeContext> =>
    parseHtml(await get(`${LETTERBOXD_ORIGIN}${path}`));

export const selectPosters = (page: ScrapeContext): LetterboxdPoster[] =>
    selectElements(page, POSTER_SELECTOR).map((poster) => ({
        slug: poster.attribs["data-target-link"] ?? "",
        title: poster.attribs["data-item-name"] ?? "",
    }));

/**
 * Number of the page following the current one, or null if it's the last one.
 */
export const selectNextPage = (
    page: ScrapeContext,
    currentPage: number
): number | null => {
    const href = selectAttribute(page, ".paginate-nextprev .next", "href");
    const nextPage = Number.parseInt(
        getFirstMatch(LETTERBOXD_NEXT_PAGE_REGEX, href)
    );
    // Only ever move forward, so we can't get stuck in a loop.
    return nextPage > currentPage ? nextPage : null;
};

/**
 * Ensures slug starts and ends with a single slash.
 */
export const normalizeSlug = (slug: string): string =>
    "/" + slug.replace(/^\/*(.*?)\/*$/, "$1") + "/";
