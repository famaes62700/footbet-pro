export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "s-maxage=15, stale-while-revalidate=30");

  const targets = [
    { symbol: "^FCHI", stooq: "^fchi" },
    { symbol: "GLE.PA", stooq: "gle.fr" },
    { symbol: "MC.PA",  stooq: "mc.fr" },
    { symbol: "TTE.PA", stooq: "tte.fr" },
    { symbol: "AIR.PA", stooq: "air.fr" },
    { symbol: "SAN.PA", stooq: "san.fr" }
  ];

  async function fetchWithTimeout(url, ms = 3500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      return await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Accept": "application/json,text/plain,*/*"
        }
      });
    } finally {
      clearTimeout(timer);
    }
  }

  async function getOneQuote(item) {
    // 1. Essai Yahoo v8 chart (rapide et souvent plus souple que v7)
    try {
      const yUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(item.symbol)}?range=1d&interval=5m`;
      const r = await fetchWithTimeout(yUrl, 3000);
      if (r.ok) {
        const j = await r.json();
        const meta = j?.chart?.result?.[0]?.meta;
        const price = meta?.regularMarketPrice;
        const prevClose = meta?.chartPreviousClose ?? meta?.previousClose;
        if (typeof price === "number" && price > 0) {
          const chg = typeof prevClose === "number" && prevClose > 0
            ? ((price - prevClose) / prevClose) * 100
            : 0;
          return { symbol: item.symbol, regularMarketPrice: price, regularMarketChangePercent: chg, source: "yahoo" };
        }
      }
    } catch (_) {}

    // 2. Repli Stooq CSV avec timeout strict
    try {
      const sUrl = `https://stooq.com/q/l/?s=${encodeURIComponent(item.stooq)}&f=sd2t2ohlcvn&h&e=csv`;
      const r = await fetchWithTimeout(sUrl, 3000);
      if (r.ok) {
        const csv = await r.text();
        const lines = csv.trim().split(/\r?\n/);
        if (lines.length >= 2) {
          const cols = lines[1].split(",");
          const openVal = parseFloat(cols[3]);
          const closeVal = parseFloat(cols[6]);
          if (!Number.isNaN(closeVal) && closeVal > 0 && cols[6] !== "N/D") {
            const chg = (!Number.isNaN(openVal) && openVal > 0)
              ? ((closeVal - openVal) / openVal) * 100
              : 0;
            return { symbol: item.symbol, regularMarketPrice: closeVal, regularMarketChangePercent: chg, source: "stooq" };
          }
        }
      }
    } catch (_) {}

    return null;
  }

  const results = await Promise.all(targets.map(getOneQuote));
  const quotes = results.filter(Boolean);

  if (!quotes.length) {
    return res.status(200).json({
      quotes: [],
      blockedUpstream: true,
      message: "Sources externes injoignables depuis Vercel",
      updatedAt: new Date().toISOString()
    });
  }

  return res.status(200).json({
    quotes,
    blockedUpstream: false,
    updatedAt: new Date().toISOString()
  });
}
