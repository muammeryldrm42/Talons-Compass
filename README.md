# Talons Compass

**Direction for every Solana token, from SOL to the long tail and tokenized stocks.**

Talons Compass runs 270+ trading strategies on live Solana DEX candles and turns their votes into one clear read per token: **Buy**, **Sell** or **Neutral**. It does this on four timeframes (15m, 1h, 4h, 1d) and gives one overall read with a conviction score.

Built for **Long Tail: a CoinGecko API Hackathon on Solana** (Superteam Earn).

**Live app:** https://compass-dusky-tau.vercel.app  
**MCP endpoint:** https://compass-dusky-tau.vercel.app/api/mcp

## Features

### 1. Direction table
- **Token lists:** Trending, Top Volume, **Gainers**, **Losers** and **Stocks**. Gainers and Losers answer "is this move still going?": the Solana coins that moved the most in 24 hours, each with its read. Pools with fake volume, almost no liquidity or a honeypot pattern (many buyers, almost no sellers) are filtered out, and stablecoins are skipped (tokenized stocks on Solana, xStocks). You can also search any Solana token by name, symbol or mint.
- **Per-timeframe reads:** each token gets a direction and strength on 15m, 1h, 4h and 1d.
- **Overall read:** a weighted score from −1 to +1. When at least three timeframes agree, the read is marked **STRONG**.
- **Filters and sorting:** show only Buy, Sell or Neutral tokens, and sort by conviction.
- **Honest data:** a timeframe with fewer than 60 candles is shown as `n/a`. Nothing is estimated or filled in.
- **Fast loads:** a whole list is read on the server in one request (`/api/scan`) and cached on Vercel's CDN for two minutes, refreshing in the background, so most visitors see every read at once. Anything it misses is read token by token.

### SOL treasuries (Tools menu)
Every public company CoinGecko tracks with SOL on its balance sheet. The headline answers "how are SOL treasury companies doing?": the combined profit or loss of the companies that disclosed what they paid. The table shows SOL held, share of supply, value, average cost per SOL, profit or loss, and mNAV (the company's market value against its crypto); click a company to see every SOL purchase with the date, size, price and a link to the filing or press release. A chart puts the SOL held by all companies over time next to the SOL price, with the current Compass read on SOL. Companies that never disclosed a cost are shown as "Not disclosed" and left out of the profit or loss total, never counted as free.

The **Tools** menu (top right) holds stand-alone tools like this one, apart from the main tabs.

### Solana map
A heat map of the largest Solana tokens, grouped by sector (SOL and top volume, Memes, AI agents, DePIN, DeFi, Stocks). Each box is sized by 24h DEX volume and colored by its Compass read, so one look answers "which way is the market leaning, and where is the money?". The headline gives the share of traded volume in Buy, Sell and Neutral reads. Color can switch to 24h change and size to liquidity or equal boxes, and **Download image** saves a PNG with the date and CoinGecko attribution, ready to post.

### Screener
Build your own filter on every Solana pool CoinGecko tracks: liquidity, 24h volume, FDV, pool age, 24h price change, holder count, top 10 holder share, and CoinGecko quality checks (GeckoTerminal score 75+, listed on CoinGecko, has social links). Matching pools come from CoinGecko's onchain megafilter, each one gets the full Compass read, and you can keep only Buy, Strong buy, Sell or Strong sell reads. Four presets (Fresh pools, Established, Momentum, Oversold), filters kept in the URL so a screen can be shared, and high risk pools hidden by default.

### Sectors
"Which side is Solana on today?" Memes, AI agents, DePIN, DeFi and tokenized stocks, each a CoinGecko category. The largest coins of each sector that trade actively on Solana get the full Compass read, and the sector score is their average. Dollar-pegged yield tokens, staked SOL and LP index tokens are left out, because they follow other assets.

### Watchlist
Star any token (in the table, the wallet or its page) to follow it on the Watchlist tab, with its latest read on every timeframe and a compass for the whole list. Saved in the browser only, no account.

### 2. Token page
Clicking any token, in the table, the wallet or the search, opens its own page at `/token/<mint>`:
- **Header:** token logo, price, 24h change, liquidity, volume, mint (click to copy), pool, and the overall read.
- **Plain-language summary:** one or two sentences under the read, built from rules (no AI). For example: "The daily and 4 hour charts read Buy, the 15 minute chart reads Sell. The bigger trend points up, but the short term is pulling back."
- **Token safety:** GeckoTerminal score, mint and freeze authority, honeypot flag, holder count, the share held by the 10 largest real wallets (liquidity pools, program vaults, burn addresses and exchange wallets left out), how supply is spread (top 10, 11 to 20, 21 to 40, everyone else), developer holdings, official links and a short description.
- **Price chart:** candlestick and volume chart drawn from CoinGecko OHLCV data. It follows the timeframe tabs above it.
- **Signal arrows:** the chart marks where the Compass read for that timeframe changed side over the last 120 candles (Buy below the candle, Sell above). Each past bar is read with the same 300-candle window as the live read, nothing from later candles is used, and a change counts when the read holds ±0.30 or beyond on the new side for 2 candles in a row. Computed on the server and cached on Vercel's CDN, so everyone sees the same arrows.
- **Trade in the page:** Jupiter's own swap (Jupiter Plugin, integrated mode) sits next to the chart with the token already selected, and you can switch between Buy and Sell. Jupiter routes and sends the trade with the user's wallet. Talons Compass does not run a DEX or an aggregator.
- **The read in full:** a compass with the overall score, then for each timeframe how every strategy family voted and the strongest individual votes with their reasons.

### 3. Wallet read
- **Connect or paste:** connect Phantom, Solflare or Backpack, or paste any Solana address. It is read only: nothing is ever signed or sent.
- **Holdings from Solana:** SOL, SPL tokens and Token-2022 tokens (including xStocks) are read straight from the Solana RPC.
- **Priced by CoinGecko:** each holding is priced and mapped to its deepest pool with CoinGecko's onchain API. Dust under $1 and unpriced spam airdrops are left out, and the page says how many.
- **Wallet compass:** every holding gets the same Buy, Sell or Neutral read as the Direction table. The wallet needle is the average of those reads, weighted by dollar value. An exposure bar shows how much of the wallet sits in Buy, Neutral and Sell reads.
- **Shareable:** the address is kept in the URL (`/wallet?address=...`).

### 4. Docs and backtest
`/docs` explains how a read is made, lists every CoinGecko endpoint, and publishes a full backtest of every strategy on 19 Solana tokens (majors, DeFi, infrastructure and memecoins), on 1h and 4h candles:
- **Trades:** each strategy trades with its own stop and target, 0.5% cost per trade, no look-ahead.
- **Positions:** long-only spot, the method from our Strategy DEX backtest. Buy votes buy and hold, sell votes move to cash, minimum hold of 8 bars, 0.25% per switch. Reports equity return, Sharpe, max drawdown and time in the market.
- **Trend filter:** every published result gates entries by trend (buy only above the 200-bar average, sell only below). Only the backtest uses it; the live reads are unchanged.
- **Two exit rules:** each strategy's own first target, and a 1R target one stop-distance away (1:1).
- **Costs:** results are before trading costs by default; `--cost=0.5` deducts 0.5% per round trip.
- **Robustness:** first 70% vs last 30% of every series (out of sample), t-stat of the average trade, and profit consistency across tokens. A strategy is marked robust only if it passes all of them.
- **Compass read accuracy:** how often Buy and Sell reads were right, against the base rate.
- **Honest data:** no synthetic fallback. Series without enough real candles are left out and listed.

Results are in `data/backtest.json`, generated by `npm run backtest` (engine in `lib/backtest.ts`):

```bash
COINGECKO_API_KEY=your_key npm run backtest                          # about six months, 1h and 4h, before costs
COINGECKO_API_KEY=your_key npm run backtest -- --years=2 --parallel=4  # two years, 4h and 1d
```

More than 180 days of onchain history needs a CoinGecko Analyst plan or above.

### 5. MCP server for AI agents
Compass is an MCP server at `/api/mcp` (Streamable HTTP, JSON-RPC 2.0), so agents such as Claude can call it as a tool. It is read only: trades are handed to the user as a Jupiter link to sign with their own wallet.

| Tool | What it does |
|---|---|
| `get_token_read` | Full Compass read for a token (symbol, name or mint): overall read, each timeframe's votes, strongest signals, risk flags |
| `scan_market` | Reads a list (trending, top, stocks) and ranks tokens by conviction |
| `read_wallet` | Reads every holding of a Solana wallet and the value-weighted wallet read |
| `get_signal_history` | Where the read changed side over the last 120 candles (the chart arrows) |
| `search_tokens`, `list_tokens` | Find tokens and list the filtered token lists |
| `get_backtest` | Backtest summary or one strategy's results |
| `get_token_safety` | GeckoTerminal score, mint and freeze authority, honeypot flag, holder spread and links |
| `get_trade_link` | Jupiter swap link and Compass page for a token |

Symbols are resolved through CoinGecko-listed coins first, so look-alike tokens with the same ticker are not picked.

```bash
claude mcp add --transport http talons-compass https://compass-dusky-tau.vercel.app/api/mcp
```

## How direction is calculated

1. For each token, the app picks its deepest Solana pool.
2. It pulls 300 OHLCV candles per timeframe from the CoinGecko onchain API.
3. Every strategy votes buy, sell or abstains.
4. Timeframe score = (buy − sell) / (buy + sell). A score of +0.15 or more reads Buy, −0.15 or less reads Sell, and anything in between is Neutral.
5. Overall score = weighted average (1d 35%, 4h 30%, 1h 20%, 15m 15%) of the timeframes that have data.

## How CoinGecko API is used

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}` | Candles that every strategy runs on (15m, 1h, 4h, 1d), the in-app price chart and its signal arrows |
| `/onchain/networks/solana/trending_pools?include=base_token` | Trending list, with each token's logo |
| `/coins/markets?category=solana-ecosystem&order=volume_desc` | Top Volume list: CoinGecko-listed Solana tokens, mapped to their deepest pool |
| `/onchain/search/pools?network=solana&include=base_token` | Token search |
| `/onchain/networks/solana/tokens/{mint}/pools?include=base_token` | Deepest pool and logo for a token |
| `/companies/public_treasury/solana` | SOL treasuries: companies, holdings, cost and value |
| `/entities/list`, `/public_treasury/{entity_id}` | Company ids, mNAV, average cost, links |
| `/public_treasury/{entity_id}/transaction_history?coin_ids=solana` | Every SOL purchase and sale, with sources |
| `/public_treasury/{entity_id}/solana/holding_chart` | SOL held over time (falls back to the balances in the transaction history) |
| `/coins/solana/market_chart` | SOL price line on the treasury chart |
| `/onchain/networks/solana/tokens/{mint}/top_holders?holders=40` | Top 10 real holders: pools are found because their program derived addresses sit off the ed25519 curve, exchanges by CoinGecko's label |
| `/onchain/networks/solana/tokens/{mint}/info` | Token safety panel: GeckoTerminal score, mint and freeze authority, honeypot flag, holders, links |
| `/coins/markets?category=solana-meme-coins`, `ai-agents`, `depin`, `decentralized-finance-defi` | Sectors page |
| `/coins/top_gainers_losers` | Gainers and Losers lists (coins with a Solana mint), filled out from `/coins/markets?category=solana-ecosystem` |
| `/onchain/pools/megafilter?networks=solana` | Screener: pool filters, quality checks and sorting |
| `/coins/markets?category=xstocks-ecosystem` | Tokenized stocks list |
| `/coins/list?include_platform=true` | Mapping stock coins to their Solana mints |
| `/onchain/networks/solana/tokens/multi/{mints}?include=top_pools` | Wallet holdings: USD price, name, symbol and top pool for each mint |

All calls run server-side in Next.js API routes, with response caching. The API key never reaches the browser. "Data by Coingecko API" appears wherever the data is shown.

## How Solana is used

- Every token, price, liquidity figure and candle comes from **Solana onchain DEX pools** (Raydium, Orca, Meteora, Pump and others) through CoinGecko's onchain data for the `solana` network.
- Tokenized stocks are SPL tokens on Solana. They are resolved by Solana mint address and scanned on their Solana pools.
- Each token shows its Solana pool chart in the app and can be bought or sold in place through the embedded Jupiter swap (Jupiter Plugin, Ultra), with the user's own Solana wallet.
- **Wallet read:** connects to Solana wallets (Phantom, Solflare, Backpack) and reads balances with Solana RPC (`getBalance`, `getTokenAccountsByOwner` for both the SPL Token and Token-2022 programs).

## Built during the hackathon (from December 1, 2026)

The **strategy library** (`lib/strategies`, `lib/registry.ts`, `lib/indicators.ts`) is reused from our earlier project Strategy DEX. Everything else was built from December 1:

- the CoinGecko onchain data layer (`lib/cg.ts`, `app/api/*`)
- the direction engine (`lib/direction.ts`), which reduces the strategy votes to per-timeframe and overall directions
- the Solana token lists, including tokenized stocks
- the wallet read (`app/wallet`, `app/api/wallet`)
- the in-app price chart
- the MCP server (`app/api/mcp`, `lib/mcpTools.ts`)
- the backtest engine and Docs page (`lib/backtest.ts`, `scripts/backtest.ts`, `app/docs`)
- the token page (`app/token/[mint]`) with the embedded Jupiter swap (`components/TokenSwap.tsx`)
- the whole app UI

## Setup

```bash
npm install
cp .env.example .env      # set COINGECKO_API_KEY; SOLANA_RPC_URL is optional
npm run dev               # http://localhost:3000
```

**Deploy on Vercel:** import the repo and add `COINGECKO_API_KEY` under Project Settings > Environment Variables. Add `SOLANA_RPC_URL` too if you have a private RPC (Helius or similar). Without it, the app falls back to the public Solana RPC, which is rate limited.

## Screenshots

_Add 2 to 4 screenshots or GIFs here before submitting._

## Stack

Next.js 14, TypeScript, CoinGecko Pro API (onchain + coins), [TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/), [Jupiter Plugin](https://dev.jup.ag/docs/tool-kits/plugin) for swaps.

Data by [Coingecko API](https://www.coingecko.com/en/api). For information only, not financial advice.
