import express from "express";
import { LetterboxdPoster, normalizeSlug } from "./lib/letterboxd/util";
import { transformLetterboxdMovieToRadarr } from "./lib/radarr/transform";
import {
    getMoviesDetailCached,
    LetterboxdMovieDetails,
} from "./lib/letterboxd/movie-details";
import { sendChunkedJson } from "./lib/express/send-chunked-json";
import { fetchPostersFromSlug } from "./lib/letterboxd";
import { logger } from "./lib/logger";
import { persistCache } from "./lib/cache";

const appLogger = logger.child({ module: "App" });

const PORT = Number(process.env.PORT || 5000);
const HOST = process.env.HOST || "0.0.0.0";

const app = express();
app.disable("x-powered-by");

const saveCache = process.env.CACHE_FILE
    ? persistCache(process.env.CACHE_FILE)
    : () => {};

export const server = app.listen(PORT, HOST, () =>
    appLogger.info(`Listening on ${HOST}:${PORT}`)
);

server.keepAliveTimeout = 78;

app.get("/", (_, res) => res.send("Use letterboxd.com path as path here."));

app.get("/favicon.ico", (_, res) => res.status(404).send());

app.get(/(.*)/, async (req, res) => {
    // The path is already decoded here and ends up in our logs. Control
    // characters would allow forging log lines and are never part of a slug.
    if (/[\x00-\x1f\x7f-\x9f]/.test(req.params[0])) {
        res.status(400).send("Invalid path.");
        return;
    }

    const chunk = sendChunkedJson(res);

    // Abort fetching on client close
    let isConnectionOpen = true;
    let isFinished = false;
    req.connection.once("close", () => {
        isConnectionOpen = false;
        if (!isFinished && !chunk.isEnded) {
            appLogger.warn("Client closed connection before finish.");
        }
    });

    const slug = normalizeSlug(req.params[0]);
    const limit = req.query.limit
        ? Number.parseInt(String(req.query.limit))
        : undefined;
    const errorOnEmpty = req.query.errorOnEmpty
        ? req.query.errorOnEmpty !== "false"
        : true;

    let posters: LetterboxdPoster[];

    try {
        appLogger.info(`Fetching posters for ${slug}`);
        posters = await fetchPostersFromSlug(slug);
        if (!Array.isArray(posters)) {
            throw new Error(`Fetching posters failed for ${slug}`);
        }
        if (limit) {
            posters = posters.slice(0, limit);
        }
        appLogger.debug(`Fetched ${posters.length} posters`);
    } catch (e: any) {
        isFinished = true;
        appLogger.error(`Failed to fetch posters for ${slug} - ${e?.message}`);
        chunk.fail(404, e?.message);
        isConnectionOpen = false;
        return;
    }

    if (posters.length === 0 && errorOnEmpty) {
        isFinished = true;
        chunk.fail(
            404,
            "List is empty or letterboxd page structure has changed so we can't fetch the list anymore. To disable this error, set ?errorOnEmpty=false"
        );
        isConnectionOpen = false;
        return;
    }

    const movieSlugs = posters.map((poster) => poster.slug);

    const onMovie = (movie: LetterboxdMovieDetails) => {
        // If there's no tmdb-id it may be a tv-show
        // radarr throws an error, if an entry is missing an id
        if (!movie.tmdb) {
            return;
        }
        chunk.push(transformLetterboxdMovieToRadarr(movie));
    };

    try {
        await getMoviesDetailCached(
            movieSlugs,
            7,
            onMovie,
            () => !isConnectionOpen || chunk.isEnded
        );
    } catch (e: any) {
        isFinished = true;
        appLogger.error(`Failed to fetch movies for ${slug} - ${e?.message}`);
        chunk.fail(502, e?.message);
        isConnectionOpen = false;
        return;
    }

    isFinished = true;
    chunk.end();
});

// Node doesn't stop on these signals by itself when it's running as PID 1.
for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
        appLogger.info(`Received ${signal}, shutting down`);
        saveCache();
        server.close(() => process.exit(0));
        server.closeAllConnections();
    });
}

process.on("unhandledRejection", (reason) => {
    throw reason;
});

process.on("uncaughtException", (error) => {
    appLogger.error("Uncaught Exception", error);
    process.exit(1);
});
