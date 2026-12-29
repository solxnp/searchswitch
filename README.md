# SearchSwitch — Google Custom Search JSON API Shutdown (Jan 1, 2027) Cost Calculator & Drop-In Code Migrator

**Live Tool:** https://searchcalc.solxkit.com/

Google officially discontinues the **Custom Search JSON API (`customsearch/v1`)** on **January 1, 2027**. **SearchSwitch** is a 100% client-side developer tool that helps engineering teams pick the lowest-cost replacement and migrate without rewriting downstream JSON parsers.

## What It Does

- **Interactive Monthly & 12-Month Cost Calculator:** Compares 8 search APIs (**Serper.dev**, **Bright Data SERP API**, **SearchApi**, **ScrapingBee**, **Firecrawl**, **Brave Search API**, **Tavily**, and **SerpApi**) against the discontinued Google CSE `$5/1K` baseline across standard SERP and AI/RAG workloads.
- **Instant Drop-In Adapter Generator:** Generates copy-pasteable **Node.js (`fetch`)**, **Python (`requests`)**, and **Cloudflare Worker Proxy** code that normalizes every provider's response back into Google CSE's exact `{ kind: "customsearch#search", searchInformation, items: [{ title, link, snippet, displayLink }] }` schema.
- **Zero-Tracking & Open Methodology:** Runs 100% inside the browser (zero cookies, zero server uploads) with RFC-4180 CSV export and shareable scenario URLs.

## Quick Links

- Full 8-Provider Calculator & Code Migrator: https://searchcalc.solxkit.com/
- Migrate to SearchApi: https://searchcalc.solxkit.com/migrate/searchapi.html
- Migrate to Bright Data SERP API: https://searchcalc.solxkit.com/migrate/bright-data.html
- Migrate to ScrapingBee: https://searchcalc.solxkit.com/migrate/scrapingbee.html
- Migrate to Firecrawl: https://searchcalc.solxkit.com/migrate/firecrawl.html
- Methodology & Verified Sources: https://searchcalc.solxkit.com/methodology.html
