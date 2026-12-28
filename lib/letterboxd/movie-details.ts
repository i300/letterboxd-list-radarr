import pLimit from "p-limit";
import { ScrapeContext, selectAttribute, selectText } from "../scraper";
import { HttpError } from "../http";
import { getFirstMatch, getPage } from "./util";
import { createCache } from "../cache";
import { logger } from "../logger";

const moviesLogger = logger.child({ module: "MoviesDetails" });

// Cache movie details for 30 days
const MOVIE_CACHE_TIMEOUT = 30 * 24 * 60 * 60;

// New movies often get their tmdb-id later on, so check again after a day
const INCOMPLETE_MOVIE_CACHE_TIMEOUT = 24 * 60 * 60;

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

/**
 * Fails if any of the movies can't be fetched. An incomplete list has to be
 * noticeable, as radarr may remove movies which are no longer on a list.
 */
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
                    // The movie itself is gone, there's no point in trying again.
                    if (e instanceof HttpError && [404, 410].includes(e.status)) {
                        moviesLogger.warn(`'${slug}' doesn't exist, skipping.`);
                        return;
                    }
                    throw new Error(`Error fetching '${slug}' - ${e?.message}`);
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

export const getMovieDetail = async (slug: string) => {
    const details = parseMovieDetail(slug, await getPage(slug));
    // Every movie has a name, so this is an error page or an unknown structure.
    if (!details.name) {
        throw new Error("Page doesn't look like a movie");
    }
    return details;
};

export const getCachedMovieDetail = async (slug: string) => {
    const cached = cache.get(slug);
    if (cached) {
        moviesLogger.debug(`Fetched '${slug}' from cache.`);
        return cached;
    }

    const data = await getMovieDetail(slug);
    moviesLogger.debug(`Fetched '${slug}' live.`);

    cache.set(
        slug,
        data,
        data.tmdb ? MOVIE_CACHE_TIMEOUT : INCOMPLETE_MOVIE_CACHE_TIMEOUT
    );

    return data;
};
