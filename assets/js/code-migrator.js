/**
 * SearchSwitch — Google Custom Search JSON API (customsearch/v1) Drop-In Code Migrator.
 * Generates copy-pasteable Node.js, Python, and Cloudflare Worker adapters that preserve
 * Google CSE's exact `{ kind, searchInformation, items: [{ title, link, snippet, displayLink }] }` shape.
 */

function sanitizeString(value, fallback = '', maxLen = 120) {
  const cleaned = String(value ?? '').replace(/[\r\n`"\\]/g, '').trim();
  return (cleaned || fallback).slice(0, maxLen);
}

function sanitizeCountry(value) {
  const code = String(value ?? 'us').toLowerCase().replace(/[^a-z]/g, '').slice(0, 2);
  return code.length === 2 ? code : 'us';
}

function sanitizeNum(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 10;
  return Math.min(20, Math.max(1, n));
}

function buildEffectiveQuery(query, siteDomain) {
  const q = sanitizeString(query, 'shopify headless checkout', 120);
  const site = sanitizeString(siteDomain, '', 80).replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  return site ? `site:${site} ${q}` : q;
}

const PROVIDER_CONFIGS = {
  searchapi: {
    envVar: 'SEARCHAPI_KEY',
    endpointNote: 'https://www.searchapi.io/api/v1/search (engine=google)',
    nodeFetch: (q, gl, num) => `  const params = new URLSearchParams({
    engine: 'google',
    q: query,
    gl: '${gl}',
    num: String(num),
    api_key: process.env.SEARCHAPI_KEY,
  });
  const res = await fetch(\`https://www.searchapi.io/api/v1/search?\${params}\`);
  if (!res.ok) throw new Error(\`SearchApi HTTP \${res.status}\`);
  const raw = await res.json();
  const rows = raw.organic_results || [];`,
    pyFetch: (q, gl, num) => `    res = requests.get(
        "https://www.searchapi.io/api/v1/search",
        params={"engine": "google", "q": query, "gl": "${gl}", "num": num, "api_key": os.environ["SEARCHAPI_KEY"]},
        timeout=15,
    )
    res.raise_for_status()
    rows = res.json().get("organic_results", [])`,
    itemMapJs: `{
      title: r.title || '',
      link: r.link || '',
      snippet: r.snippet || '',
      displayLink: r.displayed_link || safeHost(r.link),
    }`,
    itemMapPy: `{
            "title": r.get("title", ""),
            "link": r.get("link", ""),
            "snippet": r.get("snippet", ""),
            "displayLink": r.get("displayed_link") or urlparse(r.get("link", "")).netloc,
        }`,
  },
  'bright-data': {
    envVar: 'BRIGHTDATA_API_KEY',
    endpointNote: 'https://api.brightdata.com/request (SERP API zone + brd_json=1)',
    nodeFetch: (q, gl, num) => `  const targetUrl = \`https://www.google.com/search?q=\${encodeURIComponent(query)}&gl=${gl}&num=\${num}&brd_json=1\`;
  const res = await fetch('https://api.brightdata.com/request', {
    method: 'POST',
    headers: {
      Authorization: \`Bearer \${process.env.BRIGHTDATA_API_KEY}\`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ zone: process.env.BRIGHTDATA_SERP_ZONE || 'serp_api1', url: targetUrl, format: 'raw' }),
  });
  if (!res.ok) throw new Error(\`Bright Data HTTP \${res.status}\`);
  const raw = await res.json();
  const rows = raw.organic || [];`,
    pyFetch: (q, gl, num) => `    target = f"https://www.google.com/search?q={requests.utils.quote(query)}&gl=${gl}&num={num}&brd_json=1"
    res = requests.post(
        "https://api.brightdata.com/request",
        headers={"Authorization": f"Bearer {os.environ['BRIGHTDATA_API_KEY']}", "Content-Type": "application/json"},
        json={"zone": os.environ.get("BRIGHTDATA_SERP_ZONE", "serp_api1"), "url": target, "format": "raw"},
        timeout=20,
    )
    res.raise_for_status()
    rows = res.json().get("organic", [])`,
    itemMapJs: `{
      title: r.title || '',
      link: r.link || '',
      snippet: r.description || r.snippet || '',
      displayLink: r.display_link || safeHost(r.link),
    }`,
    itemMapPy: `{
            "title": r.get("title", ""),
            "link": r.get("link", ""),
            "snippet": r.get("description") or r.get("snippet", ""),
            "displayLink": r.get("display_link") or urlparse(r.get("link", "")).netloc,
        }`,
  },
  scrapingbee: {
    envVar: 'SCRAPINGBEE_API_KEY',
    endpointNote: 'https://app.scrapingbee.com/api/v1/store/google',
    nodeFetch: (q, gl, num) => `  const params = new URLSearchParams({
    api_key: process.env.SCRAPINGBEE_API_KEY,
    search: query,
    country_code: '${gl}',
    nb_results: String(num),
  });
  const res = await fetch(\`https://app.scrapingbee.com/api/v1/store/google?\${params}\`);
  if (!res.ok) throw new Error(\`ScrapingBee HTTP \${res.status}\`);
  const raw = await res.json();
  const rows = raw.organic_results || [];`,
    pyFetch: (q, gl, num) => `    res = requests.get(
        "https://app.scrapingbee.com/api/v1/store/google",
        params={"api_key": os.environ["SCRAPINGBEE_API_KEY"], "search": query, "country_code": "${gl}", "nb_results": num},
        timeout=20,
    )
    res.raise_for_status()
    rows = res.json().get("organic_results", [])`,
    itemMapJs: `{
      title: r.title || '',
      link: r.url || r.link || '',
      snippet: r.description || r.snippet || '',
      displayLink: r.displayed_url || safeHost(r.url || r.link),
    }`,
    itemMapPy: `{
            "title": r.get("title", ""),
            "link": r.get("url") or r.get("link", ""),
            "snippet": r.get("description") or r.get("snippet", ""),
            "displayLink": r.get("displayed_url") or urlparse(r.get("url") or r.get("link", "")).netloc,
        }`,
  },
  firecrawl: {
    envVar: 'FIRECRAWL_API_KEY',
    endpointNote: 'https://api.firecrawl.dev/v1/search (returns optional Markdown)',
    nodeFetch: (q, gl, num) => `  const res = await fetch('https://api.firecrawl.dev/v1/search', {
    method: 'POST',
    headers: {
      Authorization: \`Bearer \${process.env.FIRECRAWL_API_KEY}\`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, country: '${gl}', limit: num }),
  });
  if (!res.ok) throw new Error(\`Firecrawl HTTP \${res.status}\`);
  const raw = await res.json();
  const rows = raw.data || [];`,
    pyFetch: (q, gl, num) => `    res = requests.post(
        "https://api.firecrawl.dev/v1/search",
        headers={"Authorization": f"Bearer {os.environ['FIRECRAWL_API_KEY']}", "Content-Type": "application/json"},
        json={"query": query, "country": "${gl}", "limit": num},
        timeout=20,
    )
    res.raise_for_status()
    rows = res.json().get("data", [])`,
    itemMapJs: `{
      title: r.title || '',
      link: r.url || '',
      snippet: r.description || (r.markdown || '').slice(0, 240),
      displayLink: safeHost(r.url),
    }`,
    itemMapPy: `{
            "title": r.get("title", ""),
            "link": r.get("url", ""),
            "snippet": r.get("description") or ((r.get("markdown") or "")[:240]),
            "displayLink": urlparse(r.get("url") or "").netloc,
        }`,
  },
  serper: {
    envVar: 'SERPER_API_KEY',
    endpointNote: 'https://google.serper.dev/search',
    nodeFetch: (q, gl, num) => `  const res = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'X-API-KEY': process.env.SERPER_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ q: query, gl: '${gl}', num }),
  });
  if (!res.ok) throw new Error(\`Serper HTTP \${res.status}\`);
  const raw = await res.json();
  const rows = raw.organic || [];`,
    pyFetch: (q, gl, num) => `    res = requests.post(
        "https://google.serper.dev/search",
        headers={"X-API-KEY": os.environ["SERPER_API_KEY"], "Content-Type": "application/json"},
        json={"q": query, "gl": "${gl}", "num": num},
        timeout=15,
    )
    res.raise_for_status()
    rows = res.json().get("organic", [])`,
    itemMapJs: `{
      title: r.title || '',
      link: r.link || '',
      snippet: r.snippet || '',
      displayLink: safeHost(r.link),
    }`,
    itemMapPy: `{
            "title": r.get("title", ""),
            "link": r.get("link", ""),
            "snippet": r.get("snippet", ""),
            "displayLink": urlparse(r.get("link", "")).netloc,
        }`,
  },
  'brave-search': {
    envVar: 'BRAVE_API_KEY',
    endpointNote: 'https://api.search.brave.com/res/v1/web/search',
    nodeFetch: (q, gl, num) => `  const params = new URLSearchParams({ q: query, country: '${gl.toUpperCase()}', count: String(num) });
  const res = await fetch(\`https://api.search.brave.com/res/v1/web/search?\${params}\`, {
    headers: { 'X-Subscription-Token': process.env.BRAVE_API_KEY, Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(\`Brave Search HTTP \${res.status}\`);
  const raw = await res.json();
  const rows = raw.web?.results || [];`,
    pyFetch: (q, gl, num) => `    res = requests.get(
        "https://api.search.brave.com/res/v1/web/search",
        headers={"X-Subscription-Token": os.environ["BRAVE_API_KEY"], "Accept": "application/json"},
        params={"q": query, "country": "${gl.toUpperCase()}", "count": num},
        timeout=15,
    )
    res.raise_for_status()
    rows = res.json().get("web", {}).get("results", [])`,
    itemMapJs: `{
      title: r.title || '',
      link: r.url || '',
      snippet: r.description || '',
      displayLink: safeHost(r.url),
    }`,
    itemMapPy: `{
            "title": r.get("title", ""),
            "link": r.get("url", ""),
            "snippet": r.get("description", ""),
            "displayLink": urlparse(r.get("url", "")).netloc,
        }`,
  },
  tavily: {
    envVar: 'TAVILY_API_KEY',
    endpointNote: 'https://api.tavily.com/search',
    nodeFetch: (q, gl, num) => `  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: process.env.TAVILY_API_KEY, query, max_results: num, search_depth: 'basic' }),
  });
  if (!res.ok) throw new Error(\`Tavily HTTP \${res.status}\`);
  const raw = await res.json();
  const rows = raw.results || [];`,
    pyFetch: (q, gl, num) => `    res = requests.post(
        "https://api.tavily.com/search",
        json={"api_key": os.environ["TAVILY_API_KEY"], "query": query, "max_results": num, "search_depth": "basic"},
        timeout=15,
    )
    res.raise_for_status()
    rows = res.json().get("results", [])`,
    itemMapJs: `{
      title: r.title || '',
      link: r.url || '',
      snippet: (r.content || '').slice(0, 280),
      displayLink: safeHost(r.url),
    }`,
    itemMapPy: `{
            "title": r.get("title", ""),
            "link": r.get("url", ""),
            "snippet": (r.get("content") or "")[:280],
            "displayLink": urlparse(r.get("url") or "").netloc,
        }`,
  },
  serpapi: {
    envVar: 'SERPAPI_KEY',
    endpointNote: 'https://serpapi.com/search.json (engine=google)',
    nodeFetch: (q, gl, num) => `  const params = new URLSearchParams({
    engine: 'google',
    q: query,
    gl: '${gl}',
    num: String(num),
    api_key: process.env.SERPAPI_KEY,
  });
  const res = await fetch(\`https://serpapi.com/search.json?\${params}\`);
  if (!res.ok) throw new Error(\`SerpApi HTTP \${res.status}\`);
  const raw = await res.json();
  const rows = raw.organic_results || [];`,
    pyFetch: (q, gl, num) => `    res = requests.get(
        "https://serpapi.com/search.json",
        params={"engine": "google", "q": query, "gl": "${gl}", "num": num, "api_key": os.environ["SERPAPI_KEY"]},
        timeout=15,
    )
    res.raise_for_status()
    rows = res.json().get("organic_results", [])`,
    itemMapJs: `{
      title: r.title || '',
      link: r.link || '',
      snippet: r.snippet || '',
      displayLink: r.displayed_link || safeHost(r.link),
    }`,
    itemMapPy: `{
            "title": r.get("title", ""),
            "link": r.get("link", ""),
            "snippet": r.get("snippet", ""),
            "displayLink": r.get("displayed_link") or urlparse(r.get("link", "")).netloc,
        }`,
  },
};

export function generateDropInAdapter({
  providerId = 'searchapi',
  runtime = 'node',
  query = 'shopify headless checkout',
  siteDomain = '',
  country = 'us',
  num = 10,
} = {}) {
  const cfg = PROVIDER_CONFIGS[providerId] || PROVIDER_CONFIGS.searchapi;
  const effectiveQuery = buildEffectiveQuery(query, siteDomain);
  const gl = sanitizeCountry(country);
  const count = sanitizeNum(num);

  if (runtime === 'python') {
    return `# Drop-in replacement for Google Custom Search JSON API (customsearch/v1)
# Target: ${cfg.endpointNote}
# Required env: ${cfg.envVar}
import os
from urllib.parse import urlparse
import requests


def google_cse_compat_search(query: str, num: int = ${count}) -> dict:
${cfg.pyFetch(effectiveQuery, gl, count)}
    items = [
        ${cfg.itemMapPy}
        for r in rows[:num]
    ]
    return {
        "kind": "customsearch#search",
        "searchInformation": {"totalResults": str(len(items))},
        "items": items,
    }


if __name__ == "__main__":
    data = google_cse_compat_search(${JSON.stringify(effectiveQuery)}, num=${count})
    print(f"Normalized {len(data['items'])} Google-CSE-compatible items")`;
  }

  if (runtime === 'worker') {
    const cleanSite = sanitizeString(siteDomain, '', 80).replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    const workerFetch = cfg.nodeFetch(effectiveQuery, gl, count)
      .replaceAll('process.env.', 'env.');
    const siteDefaultExpr = cleanSite ? ` || ${JSON.stringify(cleanSite)}` : '';
    return `// Cloudflare Worker Drop-In Proxy for Google Custom Search JSON API
// Swap ONLY your base URL:
//   OLD: https://www.googleapis.com/customsearch/v1?q=...&num=${count}
//   NEW: https://your-cse-proxy.workers.dev/customsearch/v1?q=...&num=${count}
// Set Worker secret: wrangler secret put ${cfg.envVar}

function safeHost(url) {
  try { return new URL(url).hostname; } catch { return ''; }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const q = url.searchParams.get('q') || '';
    if (!q.trim()) {
      return Response.json({ error: { code: 400, message: 'Missing query parameter q' } }, { status: 400 });
    }
    const siteSearch = url.searchParams.get('siteSearch')${siteDefaultExpr} || '';
    const query = siteSearch ? \`site:\${siteSearch} \${q.trim()}\` : q.trim();
    const rawNum = Number(url.searchParams.get('num'));
    const num = Number.isFinite(rawNum) && rawNum > 0 ? Math.min(20, Math.max(1, Math.round(rawNum))) : ${count};
${workerFetch}
    const items = rows.slice(0, num).map((r) => (${cfg.itemMapJs}));
    return Response.json({
      kind: 'customsearch#search',
      searchInformation: { totalResults: String(items.length) },
      items,
    });
  },
};`;
  }

  return `// Drop-in Node.js 18+ replacement for Google Custom Search JSON API (customsearch/v1)
// Target: ${cfg.endpointNote}
// Required env: ${cfg.envVar}

function safeHost(url) {
  try { return new URL(url).hostname; } catch { return ''; }
}

export async function googleCseCompatSearch(query, num = ${count}) {
${cfg.nodeFetch(effectiveQuery, gl, count)}
  const items = rows.slice(0, num).map((r) => (${cfg.itemMapJs}));
  return {
    kind: 'customsearch#search',
    searchInformation: { totalResults: String(items.length) },
    items,
  };
}

// Example call keeping your existing downstream items[].{title,link,snippet} parser untouched:
const data = await googleCseCompatSearch(${JSON.stringify(effectiveQuery)}, ${count});
console.log(\`Normalized \${data.items.length} Google-CSE-compatible items\`);`;
}

export function getSupportedProviderIds() {
  return Object.keys(PROVIDER_CONFIGS);
}
