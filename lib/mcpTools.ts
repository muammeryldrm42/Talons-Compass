// Tool definitions of the Talons Compass MCP server (used by the server and the Docs page)
export const LISTS = ["trending", "top", "gainers", "losers", "stocks", "stockmemes"] as const;

export const TOOLS = [
  {
    name: "get_token_read",
    description: "Compass read for one Solana token: 270+ trading strategies vote on 15m, 1h, 4h and 1d candles (CoinGecko onchain data). Returns the overall Buy/Sell/Neutral read with a -1..+1 score, each timeframe's votes, the strongest signals with reasons, token stats and risk flags. Accepts a symbol, name or mint address.",
    inputSchema: { type: "object", properties: { token: { type: "string", description: "Symbol (JUP), name (Jupiter) or Solana mint address." } }, required: ["token"], additionalProperties: false },
  },
  {
    name: "scan_market",
    description: "Read every token in a Solana list and rank them by conviction. The 'what has the strongest Buy or Sell read right now?' tool.",
    inputSchema: {
      type: "object",
      properties: {
        list: { type: "string", enum: [...LISTS], description: "trending (24h trending pools), top (most traded CoinGecko-listed Solana tokens), gainers or losers (biggest 24h movers on Solana) stocks (tokenized stocks, xStocks) or stockmemes (trending tokens whose pool is paired with a tokenized stock, like SI / NVDAx). Default trending." },
        direction: { type: "string", enum: ["buy", "sell", "any"], description: "Only Buy reads, only Sell reads, or both (default any)." },
        limit: { type: "number", description: "How many tokens to read, 1 to 15 (default 10)." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "read_wallet",
    description: "Read a Solana wallet: its holdings (SOL, SPL and Token-2022 tokens, priced by CoinGecko), the Compass read of each, and the wallet's overall read weighted by dollar value. Read only.",
    inputSchema: { type: "object", properties: { address: { type: "string", description: "Solana wallet address." } }, required: ["address"], additionalProperties: false },
  },
  {
    name: "get_signal_history",
    description: "Where the Compass read for one timeframe changed side over the last 120 candles (the arrows on the Compass chart), plus the current read. Each past candle is read with the same window as the live read, without later data.",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string", description: "Symbol, name or Solana mint address." },
        timeframe: { type: "string", enum: ["15m", "1h", "4h", "1d"], description: "Default 4h." },
      },
      required: ["token"],
      additionalProperties: false,
    },
  },
  {
    name: "search_tokens",
    description: "Find Solana tokens by symbol, name or mint. Returns pools with liquidity, 24h volume and risk flags.",
    inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"], additionalProperties: false },
  },
  {
    name: "list_tokens",
    description: "List the tokens in a Compass list without reading them: trending, top volume, movers, tokenized stocks or stock memes (tokens paired with a tokenized stock). Wash-traded and near-empty pools are already filtered out.",
    inputSchema: { type: "object", properties: { list: { type: "string", enum: [...LISTS] }, limit: { type: "number", description: "1 to 30, default 20." } }, required: ["list"], additionalProperties: false },
  },
  {
    name: "get_backtest",
    description: "Results of the Compass backtest (19 Solana tokens, every strategy, trend filter): overall summary, or one strategy's numbers when a name is given (win rate, return per token, t-stat, first 70% vs last 30%, robust flag).",
    inputSchema: { type: "object", properties: { strategy: { type: "string", description: "Optional strategy name or id, e.g. 'Williams %R'." } }, additionalProperties: false },
  },
  {
    name: "get_token_safety",
    description: "Safety check for one Solana token from CoinGecko onchain token info: GeckoTerminal score (0-100), mint and freeze authority, honeypot flag, holder count and top-holder concentration, developer holdings and official links. Use before suggesting a trade on an unfamiliar token.",
    inputSchema: { type: "object", properties: { token: { type: "string", description: "Symbol, name or Solana mint address." } }, required: ["token"], additionalProperties: false },
  },
  {
    name: "get_smart_money",
    description: "The most profitable wallets on a Solana token from CoinGecko onchain trader data: realized and unrealized profit, average buy and sell price, and whether each wallet still holds, is trimming or has exited, with a one-line summary next to the Compass read. Covers tokens created after September 2023.",
    inputSchema: { type: "object", properties: { token: { type: "string", description: "Symbol, name or Solana mint address." }, limit: { type: "number", description: "Wallets to return, 1 to 20. Default 10." } }, required: ["token"], additionalProperties: false },
  },
  {
    name: "check_before_buy",
    description: "One report before buying a Solana token for a given trade size: mint and freeze authority, honeypot flag, share of the 10 largest real wallets, liquidity, estimated price impact of the trade, trading quality (fake volume, one-sided trading), whether the most profitable wallets still hold, and the Compass read. Also the nearest support and resistance on the 1h chart, pool age, CoinGecko listing and the latest news.",
    inputSchema: { type: "object", properties: { token: { type: "string", description: "Solana token mint, pool address or symbol (like WIF)" }, usd: { type: "number", description: "Trade size in US dollars. Default 500." } }, required: ["token"], additionalProperties: false },
  },
  {
    name: "get_futures",
    description: "Leverage on Solana tokens that have futures: open interest in USD, its 1h and 24h change, funding rate (percent per funding period, positive means longs pay shorts) and futures volume, aggregated by CoinGecko across exchanges. Flags tokens where the crowd leans against the Compass read (crowded long with a Sell read, crowded short with a Buy read).",
    inputSchema: { type: "object", properties: { limit: { type: "number", description: "Tokens to return, 1 to 50. Default 15." } }, additionalProperties: false },
  },
  {
    name: "get_flip_prices",
    description: "The prices at which the Compass read would change: for the overall read and each timeframe, the nearest price above and below the current one where the read changes side, plus where it would turn Buy and turn Sell. Worked out by giving the current candle a different close and running every strategy again, from 30% below to 30% above the price. Useful for alerts and for knowing what has to happen for the read to flip.",
    inputSchema: { type: "object", properties: { token: { type: "string", description: "Symbol, name or Solana mint address." } }, required: ["token"], additionalProperties: false },
  },
  {
    name: "get_fresh_tokens",
    description: "Solana tokens launched in the last 24 hours (first pool under a day old, $10K+ liquidity and volume, not yet listed on CoinGecko), each run through a safety check: mint and freeze authority, honeypot flag, fake volume or one-sided trading, liquidity, and the share of the 10 largest real wallets. Tokens that pass get the Compass read when they have enough history.",
    inputSchema: { type: "object", properties: { verdict: { type: "string", enum: ["safe", "caution", "danger", "all"], description: "safe: passed every check (default). caution: one open question. danger: failed a check." }, limit: { type: "number", description: "Tokens to return, 1 to 30. Default 10." } }, additionalProperties: false },
  },
  {
    name: "get_insights",
    description: "CoinGecko's AI-written insights and news. With a token: insights, news and guides about that token. Without one: the Solana briefing, insights about SOL and Solana-only tokens plus the latest Solana news.",
    inputSchema: { type: "object", properties: { token: { type: "string", description: "Optional symbol, name or Solana mint address. Leave out for the Solana briefing." } }, additionalProperties: false },
  },
  {
    name: "get_trade_link",
    description: "Links to trade a token: the Jupiter swap URL and the Compass token page (chart, read and embedded Jupiter swap). The agent never trades; the user opens the link and signs with their own wallet.",
    inputSchema: {
      type: "object",
      properties: {
        token: { type: "string", description: "Symbol, name or Solana mint address." },
        side: { type: "string", enum: ["buy", "sell"], description: "Default buy." },
      },
      required: ["token"],
      additionalProperties: false,
    },
  },
];
