import { selectAll, selectOne } from "css-select";
import { parseDocument } from "htmlparser2";

type Document = ReturnType<typeof parseDocument>;
type Element = Extract<Document["children"][number], { attribs: unknown }>;
export type ScrapeContext = Document | Element;

export const parseHtml = (html: string): ScrapeContext => parseDocument(html);

export const selectElements = (
    context: ScrapeContext,
    selector: string
): Element[] => selectAll<ScrapeContext, Element>(selector, context);

/**
 * Attribute of the first element matching the selector, or an empty string.
 */
export const selectAttribute = (
    context: ScrapeContext,
    selector: string,
    attribute: string
): string =>
    selectOne<ScrapeContext, Element>(selector, context)?.attribs[attribute] ??
    "";

const textOf = (node: Document["children"][number]): string => {
    if (node.type === "text") {
        return node.data;
    }
    return "children" in node ? node.children.map(textOf).join("") : "";
};

/**
 * Combined text of all elements matching the selector.
 */
export const selectText = (context: ScrapeContext, selector: string): string =>
    selectElements(context, selector).map(textOf).join("");
