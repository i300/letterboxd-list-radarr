import pLimit from "p-limit";
import { getPage, LetterboxdPoster, selectPosters } from "./util";
import { createCache } from "../cache";

const PAGE_LIMIT = 10;

// Cache popular for 120min
const CACHE_TIMEOUT = 120 * 60;

const cache = createCache<LetterboxdPoster[]>("popular", CACHE_TIMEOUT);

export const getCachedFilmsPopular = async (
    slug: string
): Promise<LetterboxdPoster[]> => {
    const cached = cache.get(slug);
    if (cached) {
        return cached;
    }

    const posters = await getFilmsPopular(slug);
    cache.set(slug, posters);
    return posters;
};

export const getFilmsPopular = async (
    slug: string
): Promise<LetterboxdPoster[]> => {
    const pageNumbers = Array.from({ length: PAGE_LIMIT }, (_, i) => i + 1);
    const limit = pLimit(2);
    const posters: LetterboxdPoster[] = [];
    const path = slug.replace(/^\/films/, "");

    await Promise.all(
        pageNumbers.map(async (page) => {
            const listPosters = await limit(() =>
                getFilmsPopularPaginated(path, page)
            );
            posters.push(...listPosters);
        })
    );

    return posters;
};

export const getFilmsPopularPaginated = async (
    path: string,
    page: number
): Promise<LetterboxdPoster[]> =>
    selectPosters(await getPage(`/films/ajax/${path}page/${page}/`));
