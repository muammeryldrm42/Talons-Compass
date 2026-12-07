# Talons Compass

**A Buy, Sell or Neutral read for every Solana token, from SOL to the long tail, with the safety checks and context to act on it.**

Talons Compass runs 276 trading strategies on live Solana DEX candles from the CoinGecko API and counts their votes into one read per token, on four timeframes. Around that read it adds what a trader needs before clicking buy: is the token safe, are the most profitable wallets still in, how far is it from its high, and what is the rest of the market doing.

Built for **Long Tail: a CoinGecko API Hackathon on Solana** (Superteam Earn).

| | |
|---|---|
| Live app | https://compass-dusky-tau.vercel.app |
| Docs and backtest | https://compass-dusky-tau.vercel.app/docs |
| Browser extension | https://compass-dusky-tau.vercel.app/extension |
| MCP server for AI agents | https://compass-dusky-tau.vercel.app/api/mcp |

## Try it in one minute

1. Open the [home page](https://compass-dusky-tau.vercel.app): every trending Solana token with its read on 15m, 1h, 4h and 1d.
2. Click any token: chart with past Buy and Sell signals, a plain-language summary, the safety panel, smart money and a Jupiter swap in the page.
3. Open **Tools > Live launches**: Solana tokens appear as they launch, and a card turns red when someone pulls the liquidity.
4. Open **Tools > Check before buying** and paste any Solana contract address with a trade size: one report says what could go wrong.
5. Open **Tools > Fresh and safe**: tokens launched in the last 24 hours, each safety checked, with the reasons spelled out.
6. Open **Tools > Compass Daily**: today's Solana market in one report, written from live data, with a ready X thread.
7. Open **Tools > Multi chart**: four tokens side by side, like a trading terminal.

## How a read is made

1. Compass finds the token's deepest Solana pool and pulls 300 candles for each timeframe (15 minutes, 1 hour, 4 hours, 1 day) from CoinGecko's onchain OHLCV endpoint.
2. Each of the 276 strategies votes buy, sell or stays out. They cover trend following, momentum, mean reversion, smart money concepts, candle patterns, volume and memecoin setups.
3. Each timeframe's score is (buy votes - sell votes) / (buy votes + sell votes), from -1 to +1. +0.15 or more reads **Buy**, -0.15 or less reads **Sell**, anything in between is **Neutral**.
4. The overall score weights the timeframes: daily 35%, 4 hour 30%, 1 hour 20%, 15 minute 15%. When at least three timeframes agree, the read is **Strong**.
5. A timeframe with fewer than 60 candles is shown as not enough history. Nothing is estimated or filled in.

A read describes what the strategies see in the price history now. It is not a forecast.

## What's inside

### Reads
- **Direction table:** Trending, Top Volume, Gainers, Losers and tokenized Stocks, each token read on four timeframes, filterable by Buy, Sell or Neutral and sortable by conviction. Fake-volume and honeypot-like pools are filtered out.
- **Token page:** price, liquidity, the full read (how every strategy family voted and the strongest votes with their reasons), a rule-based summary in plain words, a candle chart with the points where the read changed side, CoinGecko news placed on the candle it came out in (with the price move in the next 24 hours), optional support and resistance lines, and Jupiter's own swap next to the chart.
- **Wallet read:** connect or paste any Solana wallet; every holding gets a read and the wallet gets a value-weighted compass. Read only, nothing is signed.
- **Solana map:** a heat map of the largest Solana tokens by sector, sized by volume and colored by read.
- **Sectors:** Memes, AI agents, DePIN, DeFi and Stocks, each with an average read.
- **Screener:** CoinGecko's pool megafilter (liquidity, volume, FDV, age, holders, quality checks) with the read on every result.
- **Watchlist** and a **read band** scrolling across the top of every page.
- **Link previews:** a token link shared on X, Telegram or Discord shows a card with the logo, price, 24 hour change and the read on all four timeframes.

### New tokens
- **Live launches:** every new Solana token appears the moment CoinGecko indexes it, through CoinGecko's `OnchainNewToken` WebSocket channel: launchpad launches, graduations to a DEX and tokens launched straight on a DEX. Each card checks itself for 15 minutes (mint and freeze authority, honeypot flag, liquidity, buyers and sellers) and turns red when liquidity is pulled out of the pool, using the liquidity events endpoint. The WebSocket runs on the server, so the API key never reaches the browser; if the stream can't be reached, the page polls the newest pools every 10 seconds and says so.
- **Fresh and safe:** tokens launched in the last 24 hours, checked for mint and freeze authority, honeypot flags, fake volume, liquidity and the share held by the 10 largest real wallets. Passed, Caution or Failed, with every reason written out.
- **New on CoinGecko:** Solana-native tokens CoinGecko listed in the last 7 days, with the same checks and the read.
- **Launchpads:** Pump.fun, LetsBonk, Meteora DBC and Boop.fun compared on launch pace, volume, the best launch of the day and how many tokens are still trading a day after launch.

### Trader tools
- **Check before buying:** paste a contract address or symbol and your trade size, and get one report: mint and freeze authority, honeypot flag, the share of the 10 largest real wallets, liquidity, the estimated price impact of your trade, trading quality, whether the most profitable wallets still hold, and the Compass read, plus the nearest support and resistance, pool age and the latest news. Copy the report to share it.
- **Position planner:** pick a token, your bankroll and the share of it you accept to lose. Take-profit and stop levels come from repeated support and resistance on the 1h and 4h charts (2 and 3 times the risk when the chart shows none), the position is sized so the stop loses exactly your risk, and the pool's liquidity is checked for the exit. Copy the plan as text.
- **Your positions:** press "Watch this position" on a plan and Compass checks it once a minute while a tab is open. A browser notification arrives when a target or the stop is hit, liquidity falls 30% from its high, mint or freeze authority turns back on, the 10 largest wallets add 10 points, fake volume appears, five or more of the most profitable wallets sell out, or the read turns to Sell. Positions stay in the browser.
- **Multi chart:** up to four charts with their reads, saved in the link so a layout can be shared.
- **Smart money:** the 50 most profitable wallets on any token, whether each is still holding, trimming or out, and a full view of any wallet.
- **Solana AI briefing:** CoinGecko's AI insights and news, with the current read on every token they mention.

### Market
- **Compass Daily:** a daily report written by rules from every tool, with a copyable X thread and a share image.
- **Most searched:** the Solana tokens among the coins people search most on CoinGecko right now, next to the Compass read, so you can see when interest runs ahead of the chart.
- **Narratives:** which stories Solana is trading (AI, cats, dogs, politics and more) by volume growth, with their reads.
- **Holder growth:** trending and most traded Solana tokens ranked by how many holders they gained or lost in 24 hours and 7 days, from CoinGecko's onchain holder history, with a 7 day trend line and the Compass read.
- **Supply and dilution:** Solana-native tokens over $5M market cap by the share of supply circulating, fully diluted value over market cap, and the dollar value not circulating yet; tokens with most of their supply still to come are flagged. Token pages show holders, their trend and dilution in one line.
- **Insider wallets:** where a Solana token's non-circulating supply sits (team, treasury, investor and vesting wallets, from CoinGecko's supply breakdown) and what the largest of those wallets did with the token over the last 30 days, from onchain transfers by wallet. Each token is Quiet, Moving between insiders, or Supply leaving (1% of total supply or more left in 30 days, or any amount reached an exchange wallet). Every move is listed with its share of supply, dollar value, receiver and transaction. Token pages show the same in one line.
- **Futures:** open interest, its 24 hour change, funding and futures volume for every Solana-native token with futures, from CoinGecko's derivatives data per underlying coin, next to the Compass read. Tokens where the crowd leans against the chart are flagged: crowded long with a Sell read, crowded short with a Buy read. Token pages show the same in one line.
- **DEX share:** which Solana DEX is getting the volume, and who is gaining share right now.
- **Distance from high:** how far the largest Solana tokens are from their all-time high, with recovery candidates.
- **Stablecoin flows:** stablecoin money moving into or out of Solana, coin by coin.
- **SOL treasuries:** public companies holding SOL, their cost, profit or loss, mNAV and every purchase.

### Everywhere else
- **Browser extension (Compass Everywhere):** a colored dot after every $CASHTAG and Solana address on X, DexScreener, Birdeye, Solscan, GeckoTerminal, Telegram Web and more. Hover for the read, safety check and smart money. Only real Solana-native tokens get a dot, so look-alike tickers are skipped.
- **MCP server:** 14 read-only tools so AI agents can ask Compass for a read, a market scan, a pre-buy check, futures positioning, a safety check, smart money, fresh tokens, insights or a trade link.

## Principles

- **Real data only.** Every number comes from the CoinGecko API, Solana RPC or DefiLlama. When data is missing, the page says so instead of guessing.
- **Safety first.** Fake volume, one-sided trading, active mint or freeze authority and honeypot flags are surfaced everywhere a token appears.
- **Real holders.** Top holder figures leave out liquidity pools and program vaults (their addresses sit off the ed25519 curve), burn addresses and exchange wallets.
- **Native tokens.** A ticker maps to the Solana-native coin CoinGecko lists with that symbol, never to an unlisted copy.
- **No custody.** Compass never holds funds or signs anything. Trades open in Jupiter with the user's own wallet.

## How the CoinGecko API is used

All calls run on the server; the API key never reaches the browser. "Data by CoinGecko API" appears wherever the data is shown.

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}` | Candles for every read, every chart, the signal arrows and the backtest |
| `/onchain/networks/solana/trending_pools` | Trending list |
| `/onchain/networks/solana/tokens/{mint}/pools` | A token's deepest pool, its age and logo |
| `/onchain/networks/solana/pools/{pool}` | Reading a pool address from a DexScreener or GeckoTerminal link |
| `/onchain/networks/solana/pools?sort=h24_volume_usd_desc` | DEX share: the 200 busiest pools |
| `/onchain/search/pools` | Token search |
| `wss://stream.coingecko.com/v1`, channel `OnchainNewToken` | Live launches: new tokens and graduations as they happen |
| `/onchain/networks/solana/pools/{pool}/liquidity_events` | Live launches: liquidity pulled out of a new pool |
| `/onchain/networks/solana/new_pools` | Live launches: fallback when the stream can't be reached |
| `/onchain/pools/megafilter` | Screener, Fresh and safe, and Launchpads (each launchpad is its own DEX id) |
| `/onchain/networks/solana/tokens/{mint}/info` | Safety: GeckoTerminal score, mint and freeze authority, honeypot flag, holders, links |
| `/onchain/networks/solana/tokens/{mint}/top_holders` | The 10 largest real wallets |
| `/onchain/networks/solana/tokens/multi/{mints}` | Wallet holdings, and launchpad survival with each token's top pools |
| `/onchain/networks/solana/tokens/{mint}/top_traders` | Smart money |
| `/onchain/wallets/{address}/pnl`, `/balances`, `/onchain/networks/solana/wallets/{address}/trades` | Smart money wallet view |
| `/onchain/categories`, `/onchain/categories/{id}/pools` | Narratives |
| `/coins/markets` | Top Volume, Sectors, Stocks, Distance from high, New on CoinGecko prices, stablecoin peg check |
| `/onchain/networks/solana/tokens/{mint}/holders_chart` | Holder growth: holder count over 7 days |
| `/coins/{id}/supply_breakdown` | Insider wallets: the wallets holding non-circulating supply |
| `/onchain/networks/solana/wallets/{address}/transfers` | Insider wallets: what those wallets did with the token in 30 days |
| `/derivatives/underlyings` | Futures: open interest, its change, funding and volume per Solana token |
| `/coins/top_gainers_losers` | Gainers and Losers |
| `/coins/list?include_platform=true` | Mapping coins to Solana mints and their home chain |
| `/coins/list/new`, `/coins/{id}` | New on CoinGecko |
| `/search` | Matching a cashtag to the right Solana-native coin |
| `/search/trending` | Most searched: the coins people search most on CoinGecko |
| `/insights`, `/news` | Solana AI briefing and token news |
| `/companies/public_treasury/solana`, `/entities/list`, `/public_treasury/{id}`, `/transaction_history`, `/holding_chart` | SOL treasuries |
| `/coins/solana/market_chart` | SOL price lines |

## How Solana is used

- Every price, candle and liquidity figure comes from Solana DEX pools (Raydium, Orca, Meteora, PumpSwap and others) through CoinGecko's onchain data.
- Tokenized stocks are SPL tokens, read on their Solana pools by mint address.
- Wallet reads use Solana RPC (`getBalance`, `getTokenAccountsByOwner` for SPL Token and Token-2022). Stablecoin supply minted on Solana is read live with `getTokenSupply`.
- Trades run through the embedded Jupiter swap with the user's Solana wallet.

## Backtest

The [Docs page](https://compass-dusky-tau.vercel.app/docs#backtest) publishes a backtest of all 276 strategies on 19 Solana tokens (majors, DeFi, infrastructure and memecoins), on 1 hour and 4 hour candles from CoinGecko onchain data. Each strategy trades with its own stop and target, with a trend filter and no look-ahead. Results are split into the first 70% and the last 30% of every series to check that they hold out of sample, and a strategy is marked robust only if it passes significance and consistency tests too. The page also shows how often Compass Buy and Sell reads were right against the base rate. Series without enough real candles are left out and listed; nothing is synthetic.

## Built during the hackathon (from December 1, 2026)

The strategy library (`lib/strategies`, `lib/registry.ts`, `lib/indicators.ts`) comes from our earlier project, Strategy DEX. Everything else was built during the hackathon:

- the CoinGecko data layer and every API route
- the direction engine that turns strategy votes into timeframe and overall reads
- the direction table, token lists, tokenized stocks, search and watchlist
- the token page: chart, signal arrows, support and resistance, summary, safety panel and Jupiter swap
- the wallet read, Solana map, Sectors and Screener
- Live launches, Fresh and safe, New on CoinGecko and Launchpads
- Check before buying, the Position planner, the position watcher, Multi chart, Smart money and the Solana AI briefing
- Compass Daily, Most searched, Narratives, Holder growth, Supply and dilution, Insider wallets, Futures, DEX share, Distance from high, Stablecoin flows and SOL treasuries
- the read band, the grouped Tools menu and link preview images with the live read for every token
- the Compass Everywhere browser extension
- the MCP server
- the backtest engine and the Docs page

## Built with

Next.js 14 and TypeScript on Vercel, the CoinGecko Pro API (onchain and coins), Solana RPC, DefiLlama stablecoin data, [TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/) and the [Jupiter Plugin](https://dev.jup.ag/docs/tool-kits/plugin).

Data by [CoinGecko API](https://www.coingecko.com/en/api). For information only, not financial advice.
