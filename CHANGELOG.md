# 2.1.0

- Fail the request if a movie can't be fetched, instead of returning an incomplete list which looks complete. The same goes for timeouts and empty pages within a list
- Retry temporary errors from letterboxd
- Don't cache pages which aren't movies. Check movies without a tmdb-id again after a day instead of 30
- Add `CACHE_FILE` to keep the cache across restarts
- Remove undocumented environment variable which disabled the robots.txt check

# 2.0.0

First version of the fork, made for running locally.

- Replace redis with an in-memory cache. `REDIS_URL` is no longer used
- Movie details and lists can no longer overwrite each other in the cache
- Replace axios and kanpai-scraper with `fetch`, htmlparser2 and css-select. Update all other vulnerable dependencies
- Only send requests to letterboxd.com, even if redirected. Check redirects against the robots.txt, too
- Limit duration and size of requests to letterboxd
- Reject paths containing control characters, which allowed forging log lines
- Shut down immediately on SIGTERM and SIGINT
- Add `HOST` to configure the address to listen on
- Docker image runs as non-root, without capabilities and with a read-only filesystem. It no longer contains npm, yarn or a compiler
- Remove render and heroku setup
- Fail the build on type errors
- Add tests

# 1.3.0

- Add support for user review lists (`/screeny05/reviews/`) (Thank you @benjroy)
- Add support for Studio filmographies (`/studio/a24/`, etc.)
- Only the default (most popular) page is returned. Further pagination is blocked by Cloudflare (see `lib/letterboxd/studio.ts`).
- Cache movie details for 30 days instead of indefinitely, so redis no longer grows without bound
- Fix requests failing when redis is full (`OOM command not allowed when used memory > 'maxmemory'`). Cache reads and writes are now best-effort and never fail a request
- Fix broken write-after-flush in chunkstreamer

# 1.2.3

- Add support for redis + TLS DSNs
- Skip redis cache if not available

# 1.2.2

- Fix selector for lists showing as grid per default, e.g. /actor/tom-hanks/

# 1.2.1

- Unify selectors for regular list and popular list (Thank you @benjroy)

# 1.2.0

- Throw 404 error on empty lists by default.
- Add `errorOnEmpty` query parameter to disable 404 error on empty lists.
- Implement fix for letterboxd list page structure change (Thank you @szymon-romanko)
