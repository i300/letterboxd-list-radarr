import { logger } from "../logger";
import { RobotsGuard } from "./robots-guard";
import { userAgentString } from "./user-agent";

const httpLogger = logger.child({ module: "Http" });

export const LETTERBOXD_ORIGIN = "https://letterboxd.com";

const REQUEST_TIMEOUT = 20 * 1000;
const MAX_BODY_SIZE = 10 * 1024 * 1024;
const MAX_REDIRECTS = 5;

/**
 * Paths come from user input and from scraped pages. Make sure that none of
 * them, nor any redirect, can make us send requests to another host.
 */
export const resolveUrl = (url: string, base?: string): string => {
    const resolved = new URL(url, base);
    if (
        resolved.origin !== LETTERBOXD_ORIGIN ||
        resolved.username ||
        resolved.password
    ) {
        throw new Error("Refusing to fetch a URL outside of letterboxd.com");
    }
    return resolved.href;
};

const readBody = async (response: Response): Promise<string> => {
    const chunks: Uint8Array[] = [];
    let size = 0;
    // Leaving the loop by throwing also cancels the download.
    for await (const chunk of response.body ?? []) {
        size += chunk.byteLength;
        if (size > MAX_BODY_SIZE) {
            throw new Error("Response is too large");
        }
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
};

const request = async (
    url: string,
    assertAllowed: (url: string) => void
): Promise<string> => {
    // Shared between all redirects and reading the body.
    const signal = AbortSignal.timeout(REQUEST_TIMEOUT);
    let currentUrl = resolveUrl(url);

    for (let i = 0; i <= MAX_REDIRECTS; i++) {
        assertAllowed(currentUrl);

        const response = await fetch(currentUrl, {
            headers: { "User-Agent": userAgentString },
            redirect: "manual",
            signal,
        });

        const location = response.headers.get("location");
        if (response.status >= 300 && response.status < 400 && location) {
            await response.body?.cancel();
            currentUrl = resolveUrl(location, currentUrl);
            continue;
        }

        if (!response.ok) {
            await response.body?.cancel();
            throw new Error(
                `Request failed with status code ${response.status}`
            );
        }

        return await readBody(response);
    }

    throw new Error("Too many redirects");
};

const robotsGuard = new RobotsGuard(`${LETTERBOXD_ORIGIN}/robots.txt`, (url) =>
    request(url, () => {})
);

export default async function get(url: string): Promise<string> {
    if (!robotsGuard.isLoaded) {
        await robotsGuard.load();
    }

    return await request(url, (currentUrl) => {
        if (!robotsGuard.isAllowed(currentUrl)) {
            httpLogger.error(
                `Tried accessing robots.txt disallowed URL (${currentUrl}).`
            );
            throw new Error("Disallowed URL according to robots.txt");
        }
    });
}
