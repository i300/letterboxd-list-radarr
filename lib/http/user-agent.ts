import { readFileSync } from "node:fs";
import { join } from "node:path";

// Relative to the compiled file in dist/lib/http
const meta = JSON.parse(
    readFileSync(join(__dirname, "../../../package.json"), "utf8")
);

export const userAgentString =
    process.env.USER_AGENT ??
    `Mozilla/5.0 (compatible; ${meta.name}/${meta.version}; +${meta.homepage})`;
