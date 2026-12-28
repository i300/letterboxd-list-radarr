import robotsParser from "robots-parser";
import { userAgentString } from "./user-agent";

export class RobotsGuard {
    isLoaded: boolean = false;
    private parsed: null | any = null;

    constructor(
        private robotsTxtUrl: string,
        private fetchText: (url: string) => Promise<string>
    ) {}

    async load(): Promise<void> {
        const robotsTxt = await this.fetchText(this.robotsTxtUrl);
        this.parsed = robotsParser(this.robotsTxtUrl, robotsTxt);
        this.isLoaded = true;
    }

    isAllowed(url: string): boolean {
        if (!this.parsed) {
            return true;
        }

        return this.parsed.isAllowed(url, userAgentString);
    }
}
