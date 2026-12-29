# SearchSwitch — Zero-Cost Cold-Start Distribution & Backlink Kit (English)

> **Live URL:** https://searchcalc.solxkit.com/  
> **Compliance Redline:** Strictly organic developer community sharing & free directory submissions. **NEVER** run Google/Bing PPC ads on competitor brand keywords (SearchApi, Bright Data, ScrapingBee, Firecrawl, SerpApi, etc.).

---

## 1. Hacker News — `Show HN` Post

- **URL to Submit:** `https://searchcalc.solxkit.com/`
- **Title:** `Show HN: Google Custom Search JSON API shuts down Jan 1 – TCO calculator & drop-in migrator`
- **First Comment (post immediately after submitting):**
```text
Hey HN,

Google officially sunsets the Custom Search JSON API (customsearch/v1) on Jan 1, 2027, and most search results for replacements are vendor blog posts ranking themselves #1.

I built a small, 100% client-side tool (zero cookies, zero backend) to do two practical things:

1. Compare real monthly TCO across 8 alternatives (Serper, Bright Data SERP API, SearchApi, ScrapingBee, Firecrawl, Brave Search API, Tavily, SerpApi) — factoring in hidden credit multipliers (like 15 credits/search on ScrapingBee or 2–7 credits/search on Firecrawl) and 6-month prepaid credit expiry. Rankings are sorted strictly by calculated monthly USD cost.
2. Generate drop-in Node.js, Python, or Cloudflare Worker proxy adapters that normalize any of those 8 providers back to Google CSE's exact `items[].{title, link, snippet, displayLink}` JSON schema so downstream parsers don't break on Jan 1.

Pricing numbers were manually checked against official US list pages on Dec 29, 2026 (full breakdown on /methodology.html). Happy to hear if any tier changed or if there's another provider/runtime worth adding.
```

---

## 2. Reddit (`r/webdev`, `r/LocalLLaMA`, `r/SideProject`)

- **Title:** `Built a free client-side cost calculator + drop-in code migrator for the Jan 1 Google Custom Search JSON API shutdown`
- **Body:**
```text
Since Google is shutting down the Custom Search JSON API (`customsearch/v1`) on Jan 1, 2027, I got tired of reading biased "Top 10 alternatives" posts and built a neutral client-side calculator + adapter generator:

https://searchcalc.solxkit.com/

What it includes:
- Live monthly & 12-month cost comparison across 8 providers (Serper, Bright Data, SearchApi, ScrapingBee, Firecrawl, Brave Search API, Tavily, SerpApi) vs legacy Google CSE ($5/1K after 100 free/day).
- Workload switch between Standard SERP snippets and AI/RAG full-Markdown extraction (which changes credit burn on Firecrawl/Tavily/ScrapingBee).
- Drop-in Node.js, Python, and Cloudflare Worker proxy snippets that output Google CSE's exact `items[].{title, link, snippet, displayLink}` shape so you don't have to refactor downstream code.

100% client-side, no login, no tracking cookies. Full pricing sources & affiliate disclosure are linked in the footer. Let me know if any provider's pricing or response mapping needs tweaking!
```

---

## 3. Dev.to Technical Article

- **Title:** `Google Custom Search JSON API Shuts Down Jan 1, 2027: How to Migrate Without Breaking Your Parser`
- **Tags:** `webdev`, `api`, `javascript`, `python`
- **Outline / Draft:**
  1. Why `customsearch/v1` calls break on Jan 1, 2027 and why Google's enterprise Vertex AI Agent Search isn't a 1:1 open-web drop-in.
  2. Real cost traps when switching: Serper 6-month prepaid expiry, ScrapingBee 15-credit multiplier, Firecrawl 2 vs 7 RAG credits, Brave/Tavily independent index tradeoffs.
  3. The Cloudflare Worker drop-in proxy pattern (swap only the base URL and preserve `items[].{title, link, snippet, displayLink}`).
  4. Link to the interactive calculator & code generator: `https://searchcalc.solxkit.com/`.

---

## 4. Free Backlink & Developer Directory Submissions ($0)

1. **GitHub Public Repo (`https://github.com/solxnp/searchswitch`)**: Push `README.md` + add repo Website = `https://searchcalc.solxkit.com/` & topics (`google-custom-search`, `serp-api`, `search-api`, `migration-tool`, `tco-calculator`).
2. **AlternativeTo (`https://alternativeto.net/`)**: Submit SearchSwitch under Developer Tools / Google Custom Search migration utilities.
3. **SaaSHub (`https://www.saashub.com/`)**: Free listing linked to `https://searchcalc.solxkit.com/`.
4. **Awesome-Lists / GitHub Discussions**: Share only in genuine open threads asking about the Jan 1, 2027 Google CSE deprecation.
