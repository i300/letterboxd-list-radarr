# letterboxd-list-radarr

Connect radarr to letterboxd.com lists

## Usage

This is a fork of [screeny05/letterboxd-list-radarr](https://github.com/screeny05/letterboxd-list-radarr), made for running locally. See [Running](#running) for how to start it.

### Radarr v3 and up

1. Configure a new list in radarr, using the _Custom Lists_ provider.
2. Set _List URL_ to `http://localhost:5000` followed by the path to your list in letterboxd. For example: `http://localhost:5000/screeny05/list/jackie-chan-the-definitive-list/`
3. Configure the rest of the settings to your liking
4. Test & Save.

If there are any problems with v3, feel free to open an issue.

### Radarr v2

1. Configure a new list in radarr, using the _Radarr Lists_ provider.
2. Set _Radarr API URL_ to `http://localhost:5000`
3. Set _Path to list_ to whatever appears in the URL for the list of your choosing after `letterboxd.com`.

### Supported Lists:

**Note:** As of December 2026, letterboxd's Cloudflare protection may answer requests for filmographies, collections, popular movies and studios with a 403 error. Watchlists and regular lists work.

-   Watchlists: https://letterboxd.com<b>/screeny05/watchlist/</b>
-   Regular Lists: https://letterboxd.com<b>/screeny05/list/jackie-chan-the-definitive-list/</b>
-   Watched Movies: https://letterboxd.com<b>/screeny05/films/</b>
-   Reviews: https://letterboxd.com<b>/screeny05/reviews/</b>
-   Filmography:
    -   Actor: https://letterboxd.com<b>/actor/tom-hanks/</b>
    -   Director: https://letterboxd.com<b>/director/alfred-hitchcock/</b>
    -   Writer: https://letterboxd.com<b>/writer/charlie-kaufman/</b>
    -   Etc.
-   Collections: https://letterboxd.com<b>/films/in/halloween-collection/</b>
-   Popular Movies: https://letterboxd.com<b>/films/popular/</b>
    -   Note that neither filtering nor sorting is allowed according to the robots.txt. So URLs like /films/popular/genre/action, /films/popular/decade/2020s /films/by/release, etc. are not supported
    -   This list is limited to 10 pages, so a maximum of 720 movies are returned. You can limit this number with the `limit`-option
-   Studios: https://letterboxd.com<b>/studio/a24/</b>
    -   As with Popular Movies, filtering/sorting sub-paths like /studio/a24/genre/horror or /studio/a24/by/rating are not supported per the robots.txt
    -   Only the default (most popular) page of films is returned. Letterboxd's Cloudflare protection blocks scraping of further studio pages, so pagination is not supported here.
-   Lists tagged by User are not supported. Please use links to the lists themself instead.

Others may be supported, but are not tested, yet.

### Supported options

This is a list of all options you can provide to this scraper, You can set them by attaching a get-parameter to the URL like this:

`/actor/tom-hanks/?<key>=<value>`

Where `key` is the name of the option and `value` is the value you want to provide.

The following options are currently supported:

-   `limit` - Return only a maximum number of movies. This is useful for very large lists like /films/popular/
-   `errorOnEmpty` - The API will return a 404 error if the list is empty. If set to `false`, the API will return an empty list instead. Defaults to `true`.

## FAQ

### The API always returns `Disallowed URL according to robots.txt`

This means that letterboxd.com does not allow this URL to be crawled per their [robots.txt](https://letterboxd.com/robots.txt). Your URL probably contains sorting or expensive queries by letterboxd. Check the linked file to ensure your given URL does not match any of the listed paths.

## Running

There is no authentication, so only make the service reachable for the machines that need it. All examples below only listen on `127.0.0.1`.

### Using docker or podman

```
git clone https://github.com/i300/letterboxd-list-radarr.git
cd letterboxd-list-radarr
docker compose up -d --build
```

Your local instance will be available at `http://localhost:5000`.

The image doesn't need root, any capabilities or a writable filesystem, and it works with rootless podman. The provided [docker-compose.yml](docker-compose.yml) enforces all of that. If you run radarr in a container as well, put both on the same network and use `http://web:5000` instead of publishing a port.

Some rootless hosts always run containers as uid 0. That id is mapped to your own unprivileged user, and the remaining restrictions still apply.

### Using node

Requires node 22.12 or newer.

```
npm ci
npm run build
HOST=127.0.0.1 npm start
```

### Configuration

Following environment-params are supported:

-   `PORT` - The http-port which the application listens on. Defaults to `5000`
-   `HOST` - The address which the application listens on. Defaults to `0.0.0.0`, which is all interfaces
-   `LOG_LEVEL` - Set to `info` for fewer logs. Defaults to `debug`
-   `CACHE_FILE` - File to keep the cache in. Not set by default, which only keeps it in memory
-   `USER_AGENT` - Allows you to set your own user-agent string

### Caching

Lists are cached for 30 minutes, popular movies for 2 hours and movie details for 30 days. Movies without a tmdb-id are checked again after a day. The cache is kept in memory and limited in size.

Set `CACHE_FILE` to keep it across restarts. It's saved every 5 minutes and on shutdown. The provided docker-compose.yml already does this, using a volume.

### If letterboxd is unavailable

Temporary errors are retried twice. If a movie still can't be fetched, the entire request fails instead of returning an incomplete list, as radarr might otherwise remove the missing movies. Everything fetched up to that point stays cached, so the next attempt continues from there. Movies which don't exist anymore are skipped.

## Development

-   `npm run watch` - Run with debug logs and restart on changes
-   `npm test` - Run the tests
