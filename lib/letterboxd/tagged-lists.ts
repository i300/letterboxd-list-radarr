import pLimit from "p-limit";
import { logger } from "../logger";
import {
    ScrapeContext,
    selectAttribute,
    selectElements,
    selectText,
} from "../scraper";
import { getListCached } from "./list";
import {
    getFirstMatch,
    getPage,
    LetterboxdPoster,
    selectNextPage,
} from "./util";

interface LetterboxdTaggedList {
    slug: string;
    moviesCount: number;
}

export const getTaggedLists = async (
    taggedListSlug: string
): Promise<LetterboxdPoster[]> => {
    const lists: LetterboxdTaggedList[] = [];
    const posters: LetterboxdPoster[] = [];

    let nextPage: number | null = 1;
    while (nextPage) {
        const page = await getPage(`${taggedListSlug}page/${nextPage}/`);
        lists.push(...selectTaggedLists(page));
        nextPage = selectNextPage(page, nextPage);
    }
    const moviesCount = lists.reduce((sum, list) => sum + list.moviesCount, 0);
    logger.debug(`Tagged Lists contain ${moviesCount} movies.`);

    const limit = pLimit(2);
    await Promise.all(
        lists.map(async (list) => {
            const listPosters = await limit(() => getListCached(list.slug));
            logger.debug(`Fetched List ${list.slug}.`);
            posters.push(...listPosters);
        })
    );

    return posters;
};

const selectTaggedLists = (page: ScrapeContext): LetterboxdTaggedList[] =>
    selectElements(page, ".list-set .list").map((list) => ({
        slug: selectAttribute(list, "a", "href"),
        moviesCount: Number.parseInt(
            getFirstMatch(/(\d+)/, selectText(list, ".attribution .value"))
        ),
    }));
