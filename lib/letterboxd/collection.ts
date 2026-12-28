import { selectAttribute, selectElements } from "../scraper";
import { getPage, LetterboxdPoster } from "./util";

export const getCollection = async (
    collectionSlug: string
): Promise<LetterboxdPoster[]> => {
    // The letterboxd url-scheme can be pretty complex for collections,
    // and i'm too lazy to extract the collection-name from the collectionSlug.
    // Therefore we fetch the ajaxUrl from the given page itself.
    const ajaxUrl = selectAttribute(
        await getPage(collectionSlug),
        "#films-browser-list-container",
        "data-url"
    );

    const page = await getPage(ajaxUrl);
    return selectElements(page, ".poster-list .film-poster").map((poster) => ({
        slug: poster.attribs["data-target-link"] ?? "",
        title: selectAttribute(poster, ".image", "alt"),
    }));
};
