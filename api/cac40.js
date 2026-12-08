export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "s-maxage=15, stale-while-revalidate=30");

  const items = [
    { stooq: "^fchi", symbol: "^FCHI" },
    { stooq: "gle.fr", symbol: "GLE.PA" },
    { stooq: "mc.fr",  symbol: "MC.PA" },
    { stooq: "tte.fr", symbol: "TTE.PA" },
    { stooq: "air.fr", symbol: "AIR.PA" },
    { stooq: "san.fr", symbol: "SAN.PA" }
  ];

  const quotes = [];

  for (const item of items) {
    try {
      const url = `https://stooq.com/q/l/?s=${encodeURIComponent(item.stooq)}&f=sd2t2ohlcvn&h&e=csv`;
      const response = await fetch(url, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
        }
      });
      if (!response.ok) continue;

      const csv = await response.text();
      const lines = csv.trim().split(/\r?\n/);
      if (lines.length < 2) continue;

      const cols = lines[1].split(",");
      const openVal = parseFloat(cols[3]);
      const closeVal = parseFloat(cols[6]);

      if (!Number.isNaN(closeVal) && closeVal > 0) {
        const chgPct = (!Number.isNaN(openVal) && openVal > 0)
          ? ((closeVal - openVal) / openVal) * 100
          : 0;
        quotes.push({
          symbol: item.symbol,
          regularMarketPrice: closeVal,
          regularMarketChangePercent: chgPct,
          marketDate: cols[1] || "",
          marketTime: cols[2] || ""
        });
      }
    } catch (e) {}
  }

  if (!quotes.length) {
    return res.status(502).json({
      error: "Aucune cotation reçue de Stooq",
      quotes: []
    });
  }

  return res.status(200).json({
    quotes,
    updatedAt: new Date().toISOString()
  });
}
