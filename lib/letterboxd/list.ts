import {
    getPage,
    LetterboxdPoster,
    selectNextPage,
    selectPosters,
} from "./util";
import { createCache } from "../cache";

// Cache Lists for 30min
const LIST_CACHE_TIMEOUT = 30 * 60;

const cache = createCache<LetterboxdPoster[]>("list", LIST_CACHE_TIMEOUT);

export const getList = async (
    listSlug: string
): Promise<LetterboxdPoster[]> => {
    const posters: LetterboxdPoster[] = [];
    let nextPage: number | null = 1;
    while (nextPage) {
        const page = await getPage(`${listSlug}page/${nextPage}/`);
        const pagePosters = selectPosters(page);
        // We only get here if the previous page linked to this one.
        if (nextPage > 1 && pagePosters.length === 0) {
            throw new Error(`Page ${nextPage} of the list is empty`);
        }
        posters.push(...pagePosters);
        nextPage = selectNextPage(page, nextPage);
    }
    return posters;
};

export const getListCached = async (
    listSlug: string
): Promise<LetterboxdPoster[]> => {
    const cached = cache.get(listSlug);
    if (cached) {
        return cached;
    }

    const posters = await getList(listSlug);
    // Might also be an error page, so don't hold on to it.
    if (posters.length > 0) {
        cache.set(listSlug, posters);
    }
    return posters;
};
