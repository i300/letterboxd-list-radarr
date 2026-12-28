import pLimit from "p-limit";
import { ScrapeContext, selectAttribute, selectText } from "../scraper";
import { getFirstMatch, getPage } from "./util";
import { createCache } from "../cache";
import { logger } from "../logger";

const moviesLogger = logger.child({ module: "MoviesDetails" });

// Cache movie details for 30 days
const MOVIE_CACHE_TIMEOUT = 30 * 24 * 60 * 60;

const IMDB_REGEX = /imdb\.com\/title\/(.*?)(\/|$)/i;
const TMDB_REGEX = /themoviedb\.org\/movie\/(.*?)(\/|$)/;

export interface LetterboxdMovieDetails {
    slug: string;
    name: string;
    published: string;
    imdb: string;
    tmdb?: string;
}

const cache = createCache<LetterboxdMovieDetails>("movie", MOVIE_CACHE_TIMEOUT);

export const getMoviesDetailCached = async (
    slugs: string[],
    concurrencyLimit: number = 7,
    onDetail?: (movie: LetterboxdMovieDetails) => void,
    shouldCancel?: () => boolean
) => {
    // we have to remove empty entries to prevent infinite loading
    slugs = slugs.filter((slug) => slug);
    const limit = pLimit(concurrencyLimit);
    const movies = await Promise.all(
        slugs.map(async (slug) => {
            const detail = await limit(async () => {
                // Cancel running operations in case client connection closed.
                if (shouldCancel && shouldCancel()) {
                    return;
                }

                try {
                    return await getCachedMovieDetail(slug);
                } catch (e: any) {
                    moviesLogger.error(`Error fetching '${slug}'.`);
                }
            });

            if (onDetail && detail) {
                onDetail(detail);
            }
            return detail;
        })
    );
    return movies.filter((movie): movie is LetterboxdMovieDetails => !!movie);
};

export const parseMovieDetail = (
    slug: string,
    page: ScrapeContext
): LetterboxdMovieDetails => ({
    slug,
    name: selectText(page, ".headline-1"),
    published: selectText(page, "a[href^='/films/year']"),
    imdb: getFirstMatch(
        IMDB_REGEX,
        selectAttribute(page, '[data-track-action="imdb" i]', "href")
    ),
    tmdb: getFirstMatch(
        TMDB_REGEX,
        selectAttribute(page, '[data-track-action="tmdb" i]', "href")
    ),
});

export const getMovieDetail = async (slug: string) =>
    parseMovieDetail(slug, await getPage(slug));

export const getCachedMovieDetail = async (slug: string) => {
    const cached = cache.get(slug);
    if (cached) {
        moviesLogger.debug(`Fetched '${slug}' from cache.`);
        return cached;
    }

    const data = await getMovieDetail(slug);
    moviesLogger.debug(`Fetched '${slug}' live.`);

    cache.set(slug, data);

    return data;
};
