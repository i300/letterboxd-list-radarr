import { getPage, LetterboxdPoster, selectPosters } from "./util";
import { createCache } from "../cache";

// Cache studios for 30min, same as regular lists
const STUDIO_CACHE_TIMEOUT = 30 * 60;

const cache = createCache<LetterboxdPoster[]>("studio", STUDIO_CACHE_TIMEOUT);

// Letterboxd's Cloudflare challenges /studio/<slug>/page/<n>/ requests (even page/1/),
// so unlike regular lists, only the default unpaginated page is fetched here.
export const getStudioCached = async (
    studioSlug: string
): Promise<LetterboxdPoster[]> => {
    const cached = cache.get(studioSlug);
    if (cached) {
        return cached;
    }

    const posters = selectPosters(await getPage(studioSlug));
    if (posters.length > 0) {
        cache.set(studioSlug, posters);
    }
    return posters;
};
