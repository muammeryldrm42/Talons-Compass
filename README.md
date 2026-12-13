# 🧭 Talons Compass

**A Buy, Sell or Neutral read for every Solana token, from SOL to the long tail, with the safety checks and context to act on it.**

> ⚠️ For information only. Nothing here is financial advice.

[![Watch the 3 minute demo](https://img.youtube.com/vi/ytxFXsUabHs/maxresdefault.jpg)](https://youtu.be/ytxFXsUabHs)

🎬 [3 minute demo video](https://youtu.be/ytxFXsUabHs) · 🌐 [Live app](https://talons-compass.vercel.app) · 📚 [Docs and backtest](https://talons-compass.vercel.app/docs) · 🧩 [Chrome extension](https://chromewebstore.google.com/detail/ogclggbjbdajhmgjlbpddheapignamci) · 🔌 [MCP server](https://talons-compass.vercel.app/api/mcp)

Talons Compass runs **276 trading strategies** on live Solana DEX candles from the CoinGecko API and counts their votes into one read per token, on four timeframes. Most traders look at a handful of indicators and argue with themselves; Compass runs the whole library at once and shows where it agrees.

Around that read it adds what a trader needs before clicking buy: is the token safe, are the most profitable wallets still in, who holds the locked supply, is the crowd leveraged against the chart, and what the rest of the Solana market is doing.

🏆 Built for **Long Tail: a CoinGecko API Hackathon on Solana** (Superteam Earn).

### 🔎 Quick find

Every detail is explained further down this README; this table is a shortcut to the parts people look for most.

| What | Where |
|---|---|
| 🎬 The 3 minute demo video | [youtu.be/ytxFXsUabHs](https://youtu.be/ytxFXsUabHs) |
| 📸 Screenshots | [Screenshots](#-screenshots) |
| 🧪 Run it yourself | [Run it locally](#-run-it-locally) |
| 🌐 The live app | [talons-compass.vercel.app](https://talons-compass.vercel.app) |
| 📚 How every tool works | [Docs](https://talons-compass.vercel.app/docs) |
| 🦎 Every CoinGecko endpoint used, and where | [Docs: data sources](https://talons-compass.vercel.app/docs#data) |
| 📊 The full backtest, good results and bad | [Docs: backtest](https://talons-compass.vercel.app/docs#backtest), [`data/backtest.json`](data/backtest.json), [`scripts/backtest.ts`](scripts/backtest.ts) |
| 🧩 The browser extension | [Chrome Web Store](https://chromewebstore.google.com/detail/ogclggbjbdajhmgjlbpddheapignamci), [`extension/`](extension) |
| 🤖 The MCP server for AI agents | `https://talons-compass.vercel.app/api/mcp`, [`app/api/mcp/route.ts`](app/api/mcp/route.ts), [`lib/mcpTools.ts`](lib/mcpTools.ts) |
| 🧭 The read engine | [`lib/direction.ts`](lib/direction.ts), [`lib/read.ts`](lib/read.ts) |
| 🧠 The 276 strategies | [`lib/strategies`](lib/strategies), [`lib/registry.ts`](lib/registry.ts), [`lib/indicators.ts`](lib/indicators.ts) |
| 🛡️ Rug and fake volume filters | `riskFlags` and `markCopycats` in [`lib/cg.ts`](lib/cg.ts) |
| ✅ Check before buying | [`lib/check.ts`](lib/check.ts) |
| 🔍 Screener and its presets | [`lib/screener.ts`](lib/screener.ts), [`app/api/screener/route.ts`](app/api/screener/route.ts) |
| 🚀 Live launches stream and onchain logos | [`lib/launches.ts`](lib/launches.ts), [`app/api/launches`](app/api/launches), [`lib/onchainLogo.ts`](lib/onchainLogo.ts) |
| 🪐 Trading with Jupiter | [`components/TokenSwap.tsx`](components/TokenSwap.tsx) |
| ⛓️ Solana RPC and onchain reads | [`app/api/wallet/route.ts`](app/api/wallet/route.ts), [`lib/holders.ts`](lib/holders.ts), [`lib/solanaAddress.ts`](lib/solanaAddress.ts), [`lib/stables.ts`](lib/stables.ts) |
| 🦎 The CoinGecko data layer | [`lib/cg.ts`](lib/cg.ts) |
| 🗂️ Every API route | [`app/api`](app/api) |
| 🔒 Privacy | [Privacy page](https://talons-compass.vercel.app/privacy) |

---

## 🟣 Read, check and trade, all on Solana

Compass is not a dashboard you leave to go trade. The whole loop happens onchain on Solana, in one place:

| Step | What happens | Onchain |
|---|---|---|
| 🧭 **Read** | 276 strategies vote on the token's own candles | Prices and candles from the token's Solana DEX pools (Raydium, Orca, Meteora, PumpSwap, launchpads) through CoinGecko's onchain API |
| 🛡️ **Check** | Mint and freeze authority, honeypot flag, real holders, fake volume, smart money | Token accounts and authorities read onchain; pools and program vaults spotted by their off-curve addresses |
| 🎯 **Plan** | Entry, stop, targets and size from real support and resistance | The exit is checked against the pool's onchain liquidity |
| 🪐 **Trade** | **Buy or sell with Jupiter right on the token page** | Jupiter routes the swap across Solana DEXes; your own wallet signs it |
| 🔔 **Watch** | Alerts when a target, the stop, a flip price or a safety flag is hit | Liquidity pulls, authority changes and smart money exits, followed live |

### 🪐 Swap with Jupiter, without leaving the read

Every token page carries **Jupiter's own swap (Jupiter Plugin)** next to the chart, so the moment you see the read you can act on it:

- **One click to Buy or Sell:** the token is already selected; it trades against SOL, and SOL itself against USDC
- **Best route on Solana:** Jupiter finds the route across Solana's DEXes and sends the trade
- **Your wallet, your keys:** the trade is signed in your own wallet; Compass never holds funds, never sees a key and takes no fee
- **Proof onchain:** a finished swap shows a link to the transaction on Solscan
- **Jupiter everywhere you decide:** "Buy on Jupiter" in Check before buying and the Position planner, "Sell on Jupiter" in Your positions, a Jupiter button on every Live launches card and on the extension's token card on X, and a Jupiter link from the `get_trade_link` MCP tool for AI agents

### ⛓️ What Compass reads onchain

- **Solana DEX candles:** every read, chart, signal arrow and the backtest run on onchain pool candles, not exchange tickers, so long-tail tokens with no CEX listing get the same read as SOL
- **Launchpads as DEXes:** Pump.fun, LetsBonk, StonkFun, Bags.fm, Meteora DBC and Moonshot pools are read directly, from the first minutes of a token's life
- **Live launches:** new Solana pools stream in as they open, each checked for 15 minutes; a card turns red when liquidity is pulled
- **Token metadata:** logos of brand-new tokens read from their Metaplex metadata account or Token-2022 metadata extension, before any indexer has them
- **Token safety:** mint and freeze authority and the honeypot flag from onchain token info
- **Real holders:** liquidity pools and program vaults are left out because their addresses sit off the ed25519 curve; burn addresses and exchange wallets are left out too
- **Smart money and insiders:** the most profitable traders on a token, and what team, treasury and vesting wallets did with their supply in 30 days, from onchain transfers
- **Wallets:** connect Phantom, Solflare or Backpack, or paste any address; balances come straight from Solana RPC (`getBalance`, `getTokenAccountsByOwner` for SPL Token and Token-2022, which xStocks use), and connecting never signs anything
- **Stablecoins:** supply on Solana read with `getTokenSupply`
- **Tokenized stocks:** xStocks and other SPL stock tokens read on their Solana pools by mint

## 📸 Screenshots

| Direction: every token read on four timeframes | Token page: chart, read, market cap and a Jupiter swap |
|---|---|
| ![Direction list with Buy, Sell and Neutral reads on 15m, 1h, 4h and 1d](screenshots/direction.jpg) | ![JUP token page with the read, the candlestick chart and the Jupiter swap](screenshots/token.jpg) |
| **Check before buying: safety, liquidity, price impact and smart money in one report** | **Live launches: new Solana tokens as they launch, checked for 15 minutes** |
| ![Check before buying report for WIF with nine checks](screenshots/check.jpg) | ![Live launches stream with launchpad launches and graduations](screenshots/launches.jpg) |

All four are taken from the live app, with live data.

## ⚡ Try it in one minute

1. **Home page:** every trending Solana token with its read on 15m, 1h, 4h and 1d.
2. **Click any token:** chart with past Buy and Sell signals and news, a plain-language summary, the safety panel, smart money, insiders, futures and a Jupiter swap to buy or sell on the spot.
3. **Flip prices** on the token page: the exact prices where the read would turn Buy or Sell, drawn on the chart.
4. **Make a video** on the token page: a 15 second vertical clip of its chart, signals and read, ready for X and TikTok.
5. **Tools > Live launches:** Solana tokens appear as they launch; a card turns red when someone pulls the liquidity.
6. **Tools > Check before buying:** paste any contract address and a trade size; one report says what could go wrong.
7. **Tools > Position planner:** turn a token and a bankroll into entry, stop, targets and size, then watch it with alerts.
8. **Tools > Compass Daily:** today's Solana market in one report, written from live data, with a ready X thread.
9. **Tools > Multi chart:** four tokens side by side, like a trading terminal.

---

## 🗂️ Map of the app

| 🧭 Main tabs | 🆕 New tokens | 🎯 Trader tools | 📊 Market | 🌍 Everywhere |
|---|---|---|---|---|
| Direction | Live launches | Check before buying | Compass Daily | Meme machine |
| Map | Fresh and safe | Position planner | Most searched | Token video |
| Sectors | New on CoinGecko | Your positions | Narratives | Browser extension |
| Screener | Launchpads | Multi chart | Holder growth | MCP server |
| Watchlist | | Smart money | Supply and dilution | Link previews |
| Token page | | Solana AI briefing | Insider wallets | Docs and backtest |
| Flip prices | | | | |
| Wallet read | | | Futures | |
| | | | DEX share | |
| | | | Distance from high | |
| | | | Stablecoin flows | |
| | | | SOL treasuries | |

---

## ✨ What's inside

### 🧭 Direction: every Solana token, four timeframes
- **Six lists:** Trending, Top volume, Gainers, Losers, tokenized Stocks and Stock memes
- **Stock memes:** trending Solana tokens whose pool is paired with a tokenized stock (like SI / NVDAx) instead of SOL or USDC, from CoinGecko's megafilter `rwa_stock` quote preset, with the same risk filters as Trending; the $50K liquidity floor is part of the CoinGecko query, so the list fills with pools that pass it. Tokens that are themselves stocks or gold (xStocks, Ondo, Backpack Securities stocks, XAUt0) are left out using CoinGecko's tokenized asset categories and a price check against the stock they pair with
- **Four reads per token:** Buy, Sell or Neutral on 15m, 1h, 4h and 1d, plus an overall read and its score
- **Filter and sort:** show only Buy, Sell or Neutral, sort by conviction
- **Clean lists:** wash-traded pools (volume far above liquidity), one-sided trading, honeypot flags and near-empty pools are filtered out
- **Gainers and Losers that are really Solana:** CoinGecko's top movers kept to coins with a Solana mint, topped up from the Solana ecosystem, each with $50K of daily volume and a clean pool

### 🔍 Search
- **Find anything:** symbol, name, mint address or pool address
- **Paste a link:** a DexScreener or GeckoTerminal pool link opens the right token
- **Risk at a glance:** results show liquidity, 24h volume and pool flags

### 📈 Token page: the full picture for one token
- **Price and pool:** price, 24h change, liquidity, volume and the deepest Solana pool
- **The read:** overall and per timeframe, how every strategy family voted, the strongest votes with their reasons
- **Plain-language summary:** the read explained in a few sentences, written by rules, not a chatbot
- **Candle chart:** 15m, 1h, 4h and 1d, built on TradingView Lightweight Charts
- **Signal arrows:** every point in the last 120 candles where the read changed side, each computed without later data
- **News on the chart:** CoinGecko news placed on the candle it came out in, with the price move over the next 24 hours; hover a marker to read it, toggle them off
- **Flip prices on the chart:** solid lines where the read on that timeframe would change
- **Support and resistance:** optional lines from prices where the chart turned at least twice (off by default)
- **Safety panel:** GeckoTerminal score, mint and freeze authority, honeypot flag, holders, the 10 largest real wallets, developer holdings, official links
- **Official links up top:** the token's website, X, Telegram and Discord from CoinGecko sit beside the mint and pool too
- **Context lines:** check before buying link, holders and their trend, circulating supply and dilution, insider wallet activity and futures positioning, each shown only when there's real data
- **Smart money and AI insights:** the most profitable wallets on the token, and CoinGecko's insights, news and guides for it
- **Price or market cap:** the header shows market cap next to liquidity (FDV, labeled as such, when CoinGecko has no circulating supply), and the MC button switches the whole chart to market cap; an expand button fills the browser tab with the chart, opening on the latest candles
- **Trade in place with Jupiter:** Jupiter's own swap next to the chart, Buy and Sell tabs with the token preselected, signed in your wallet, with a Solscan link when it lands
- **Star it:** one click adds it to your watchlist

### 🎯 Flip prices: what would change the read
A read says what Compass thinks now. Flip prices say what the price has to do for Compass to change its mind.
- **For the overall read and every timeframe:** the nearest price above and below where the read changes, and where it would turn Buy or turn Sell
- **Example:** "The overall read is Buy. It stays Buy up to +30%; below $1.18 (-4.2%) it turns Neutral. It turns Sell at $1.11 (-9.6%)."
- **How:** the current candle is given a different close and all 276 strategies run again; twelve prices on each side from 1% to 30% away, then a binary search narrows each flip to a fraction of a percent
- **The engine is untouched:** it is only asked again with a different last close; the overall row weighs the timeframes exactly as the read does
- **Everywhere it helps:** a table on the token page, solid lines on the chart, a line in Check before buying, an alert in Your positions, a pill in token videos, and the `get_flip_prices` MCP tool
- **Honest limits:** assumes the candle's volume so far; refreshed every 5 minutes because the forming candle moves them

### 👛 Wallet read
- **Any wallet:** connect Phantom, Solflare or Backpack, or paste an address
- **Every holding read:** SOL, SPL and Token-2022 tokens, priced by CoinGecko, each with its read
- **Wallet compass:** one overall read, weighted by dollar value
- **Big wallets handled:** exchange and program wallets with hundreds of thousands of token accounts get a clear message instead of a timeout
- **Read only:** nothing is ever signed or sent

### 🗺️ Solana map
- **Heat map:** the largest Solana tokens grouped by sector
- **Sized by volume:** box area grows with the square root of volume so giants don't hide everything else
- **Colored by read:** pale inside the Neutral band, deeper green or red up to ±0.60
- **Headline:** the whole map's read, weighted by volume; click any box to open the token

### 🧩 Sectors
- **Memes, AI agents, DePIN, DeFi and Stocks:** every token read, plus the sector's average read
- **Honest gaps:** a sector with nothing trading actively on Solana says so

### 🔎 Screener
- **CoinGecko's pool megafilter:** liquidity, volume, FDV, pool age, price change, holders, top 10 share and CoinGecko's quality checks
- **Read on every match,** 20 pools at a time
- **High-risk filter:** hides pools with risk flags, staged trading and copycat launches (this week's tokens sharing a name with another mint), and tells you how many it hid
- **Presets:** Fresh pools, Established, Momentum (3+ days old, so day-old pumps don't crowd it) and Oversold

### ⭐ Watchlist and read band
- **Watchlist:** starred tokens with their live reads, saved in your browser
- **Read band:** the reads of the most traded Solana tokens scroll across the top of every page
- **Light and dark theme**

### 🚀 Live launches: tokens as they launch
- **Real time:** CoinGecko's `OnchainNewToken` WebSocket, filtered to Solana: launchpad launches, graduations to a DEX and tokens launched straight on a DEX
- **Self-checking cards:** 40 seconds after launch and every 90 seconds for 15 minutes: liquidity, volume, buyers and sellers, mint and freeze authority, honeypot flag
- **Rug signs:** a card turns red when liquidity removals reach half of what the pool held
- **Logos from the first second:** CoinGecko's logo when there is one; for tokens minutes old, the image is read from the token's own onchain metadata (Metaplex or Token-2022) through Solana RPC
- **One click to the read:** every card opens the token's Compass read, a full check or a Jupiter swap
- **Counters:** launches, graduations and pulled pools since you opened the page, each token counted once
- **Safe by design:** the socket runs on the server so the key never reaches the browser; if it can't connect, the page polls the newest pools every 10 seconds and says which mode it's in

### 🛡️ Fresh and safe
- **Last 24 hours:** tokens whose first pool is under a day old, with $10K+ liquidity and volume, not yet on CoinGecko
- **Six checks:** mint authority, freeze authority, honeypot flag, trading quality (fake volume, staged prices, copycat launches, one-sided trading), liquidity (fake liquidity fails), the 10 largest real wallets
- **Passed, Caution or Failed:** every reason written out; failed tokens are not read
- **Filter:** switch between Passed, Caution and Failed

### 🆕 New on CoinGecko
- **This week's listings:** coins CoinGecko added in the last 7 days, kept to those whose home chain is Solana
- **Same checks and the read** for each, up to 40 tokens

### 🏁 Launchpads
- **Pump.fun, LetsBonk, StonkFun, Bags.fm, Meteora DBC and Moonshot** side by side
- **Launch pace:** new pools per hour
- **Today's volume:** trading on the launchpad itself, before graduation, without fake volume or staged trading
- **Best launch of the day** on each, picked only from pools with no fake volume, staged trading or impossible price jumps
- **Survival:** how many of yesterday's tokens are still trading a day later, on any DEX

### ✅ Check before buying
- **One report:** paste a contract, pool or symbol and your trade size
- **Nine checks, each Pass, Caution or Fail:**
  - **Mint authority**, **freeze authority** and **honeypot flag** (any failure means red flags)
  - **10 largest real wallets:** 30% or more is a caution, 50% fails
  - **Liquidity:** under $50K is a caution, under $10K fails
  - **Price impact of your trade:** buy and sell slippage estimated separately, under 1% passes, 3% or more fails
  - **Trading quality:** fake volume or one-sided trading fails; wallets are counted once with CoinGecko's distinct trader count, and thousands of trades from a few dozen wallets are flagged as bot volume
  - **Smart money:** are the 20 most profitable wallets still holding? (on a token trading over a month, early winners selling is only a caution)
  - **The Compass read:** Buy passes, Neutral is a caution, Sell fails
- **Context:** flip prices, nearest support and resistance, pool age, CoinGecko listing, latest news
- **Share:** copy the whole report as text
- **Honest limits:** sniper and bundle wallets aren't in CoinGecko's data, so the report says they aren't checked

### 🎯 Position planner
- **Your inputs:** token, bankroll, the share of it you accept to lose, optional entry
- **Stop from the chart:** just under the nearest support on 1h and 4h (fixed 15% when there's none)
- **Two targets:** the next resistances above, or 2 and 3 times the risk when the chart shows none
- **Sized to your risk:** the stop loses exactly the amount you chose, capped at your bankroll
- **Risk to reward** with half sold at each target
- **Exit check:** estimated slippage selling the whole position into the pool
- **Copy the plan** as text, or watch it

### 🔔 Your positions
- **Watch a plan:** checked once a minute while a Compass tab is open
- **Browser notifications when:**
  - the price hits a target or the stop
  - liquidity falls 30% from its high
  - mint or freeze authority turns back on, or a honeypot flag appears
  - the 10 largest real wallets gain 10 points
  - a new fake-volume or one-sided pool flag appears
  - five or more of the most profitable wallets sell out
  - the overall or 4h read turns to or from Sell
  - the price comes within 2% of the flip price where the overall read turns Sell
- **Private:** positions stay in your browser; nothing is sent anywhere else

### 🖥️ Multi chart
- **Up to four charts** side by side, each with its read and signal arrows
- **Any input:** cashtag, mint or pool
- **Shareable:** the layout lives in the link
- **Auto refresh** every 2 minutes while visible

### 🐋 Smart money
- **The 50 most profitable wallets** on any token, from CoinGecko's onchain trader data
- **Holding, Trimming or Exited** for each wallet, with realized and unrealized profit and average buy and sell price
- **Headline:** what the top 20 are doing, next to the Compass read
- **Wallet view:** profit and loss, holdings (each read) and recent trades of any wallet

### 🤖 Solana AI briefing
- **CoinGecko's AI insights** that mention SOL or a Solana-native token (bridged coins left out)
- **The read on every token they mention**
- **Latest Solana news** from CoinGecko

### 📰 Compass Daily
- **Today's market in one report:** SOL's read, every sector, top movers, stablecoin flows, SOL treasuries and the AI briefing
- **Market mood:** CoinGecko's Fear & Greed Index today, a week ago and over the last 30 days
- **Written by fixed rules,** refreshed every 30 minutes; every number links back to its tool
- **Ready to post:** a copyable X thread and a share image

### 🔥 Most searched
- **What people search on CoinGecko right now,** kept to coins whose home chain is Solana
- **Rank, price, market cap and the read** side by side
- **One-line verdict:** interest and the chart agree, interest is ahead of the chart, or the coin is searched while it falls

### 🧵 Narratives
- **Which stories Solana trades:** AI, cats, dogs, politics and more, from CoinGecko's onchain categories
- **Ranked by volume and 6h volume growth;** stablecoin, wrapped, lending and RWA categories skipped
- **The read** of each narrative's top Solana tokens and their average

### 👥 Holder growth
- **Trending and most traded Solana tokens** ranked by holders gained or lost
- **24h and 7d change** from CoinGecko's onchain holder history
- **7 day trend line** and the read for each

### 💧 Supply and dilution
- **Circulating share** of supply and **FDV over market cap**
- **Dollar value not circulating yet**
- **Flagged:** under 50% circulating, or FDV 3x market cap or more
- **Clean data only:** tokens over $5M market cap with a verified circulating supply

### 🕵️ Insider wallets
- **Who holds the locked supply:** team, treasury, investor and vesting wallets, from CoinGecko's supply breakdown
- **What they did:** 30 days of onchain transfers for the largest of those wallets
- **Every move listed:** share of supply, dollar value, receiver (another insider, an exchange or elsewhere) and the transaction
- **Three states:** Quiet, Moving between insiders, or Supply leaving (1% of supply or more left, or any amount hit an exchange)

### 📊 Futures
- **Leverage on Solana tokens:** open interest, its 1h and 24h change, funding and futures volume, CoinGecko's totals across exchanges
- **Crowding:** funding of +0.02% or more is crowded long, -0.01% or less crowded short
- **Crowd against the chart:** crowded long with a Sell read, or crowded short with a Buy read, gets flagged
- **Open interest surges** of 25% or more in a day are noted

### 🔀 DEX share
- **Which Solana DEX gets the volume:** the 200 busiest pools grouped by DEX
- **Share over 24h, 6h and the last hour,** with wash-traded pools removed: volume far above liquidity, or big volume from a handful of wallets (over $1M a wallet, or $50K+ from five wallets or fewer)
- **Who's gaining:** 6h share against 24h share

### 🏔️ Distance from high
- **Solana-native tokens over $10M** and how far each is from its all-time high
- **Back to high:** how many times the price would have to grow
- **Recovery candidates** with their reads

### 💵 Stablecoin flows
- **Stablecoin supply on Solana** and its daily, weekly and monthly change, coin by coin
- **Minted on Solana,** read live from Solana RPC
- **Peg check:** a price 0.5% or more off $1 is marked
- **Weekly flow chart** for the last year

### 🏦 SOL treasuries
- **Every public company holding SOL** that CoinGecko tracks
- **Cost, profit or loss and mNAV** for each
- **Every purchase** and SOL held over time, next to the SOL price

### 🧩 Compass Everywhere: browser extension

- **Install:** [Talons Compass on the Chrome Web Store](https://chromewebstore.google.com/detail/ogclggbjbdajhmgjlbpddheapignamci), works in Chrome, Brave, Edge and Arc
- **Runs on:** X, Telegram Web, Discord, Reddit, DexScreener, GeckoTerminal, CoinGecko, Birdeye (and Birdeye Terminal) and Solscan
- **A colored compass mark** after every $CASHTAG (any case) and Solana address, including shortened addresses that link to a token page
- **Token page pill:** on DexScreener, GeckoTerminal, CoinGecko coin pages, Birdeye and Solscan, plus a mark next to the token's name in the heading and next to its shortened address; it loads first, sits above other extensions and can be dragged out of the way
- **DexScreener-proof:** DexScreener writes Solana addresses in lower case in its links; the extension takes the real spelling from the page's Solscan link
- **Hover or click for a card:** the read on all four timeframes, the summary, GeckoTerminal score, mint and freeze authority, top 10 real wallets, smart money and liquidity, with Open, Full check and Jupiter buttons
- **No look-alikes:** a cashtag maps only to the Solana-native coin CoinGecko lists, or to a tokenized stock in CoinGecko's xStocks list ($NVDAx); fiat, stablecoins and other chains' coins are never looked up
- **Popup:** today's Compass Daily and a switch to turn the marks off on the current site
- **Settings:** choose cashtags, addresses or both, and manage the sites it's off on
- **Private:** only the symbols and addresses it finds are sent, never page content

### 🔌 MCP server: Compass for AI agents
Any MCP client (Claude, Cursor and others) can ask Compass directly. **15 read-only tools:**

| Tool | What it answers |
|---|---|
| `get_token_read` | The full read for one token, with votes and strongest signals |
| `scan_market` | Which tokens in a list have the strongest Buy or Sell read right now |
| `list_tokens` | Trending, top volume, movers, tokenized stocks or stock memes, already cleaned |
| `search_tokens` | Find a token by symbol, name or mint |
| `get_signal_history` | Where the read changed side over the last 120 candles |
| `read_wallet` | A wallet's holdings, each read, and its overall read |
| `get_token_safety` | Score, authorities, honeypot flag, holders, links |
| `check_before_buy` | The nine-check pre-buy report for a trade size |
| `get_smart_money` | The most profitable wallets and what they're doing |
| `get_fresh_tokens` | Last 24 hours' launches with their safety verdict |
| `get_flip_prices` | The prices where the read would turn Buy, Sell or Neutral, overall and per timeframe |
| `get_futures` | Open interest, funding and crowd-against-the-chart flags |
| `get_insights` | CoinGecko's AI insights and news, or the Solana briefing |
| `get_backtest` | Backtest results, overall or for one strategy |
| `get_trade_link` | A Jupiter link and the Compass page; the agent never trades |

### 🤡 Meme machine
- **Today's Solana market as memes:** crypto Twitter speaks in memes, so Compass does too
- **Every number is live:** launchpad pace and survival, futures traders crowded against the read, the top gainer the strategies don't believe, the most searched token that reads Sell, the biggest drop as expectation vs reality from its real hourly closes, distance from the all-time high, stablecoin flows, holders rising while the price falls, SOL's flip price, a sector tier list and companies holding SOL
- **Only when the data is there:** a meme that has nothing true to say is left out
- **Our own templates:** six typographic designs drawn in the browser at 1080x1080, several captions each
- **Share:** another caption, download, copy the image, or open a ready X post

### 🎬 Token video
- **One click, 15 seconds:** any token's chart, signals and read as a vertical 1080x1920 video, ready for X, TikTok and Reels
- **The clip:** the token and its price, then the last 120 candles play while each Buy or Sell signal lands on its candle, then the read on all four timeframes, then a closing card with the overall read, score, flip prices and summary
- **Pick the chart:** 15m, 1h, 4h or 1d
- **Made in your browser:** frames are drawn on a canvas and encoded to MP4 with WebCodecs, faster than real time; nothing is uploaded
- **Share:** download it, share it straight to apps from a phone, or open a ready X post
- **From any token page:** "Make a video" opens it with that token and timeframe

### 🖼️ Link previews
- **Share any token link** on X, Telegram or Discord: the preview shows the logo, price, 24h change and the read on all four timeframes
- **Drawn live on the server** when the link is shared

### 📚 Docs
- **About, every tool explained:** how it picks tokens, what it counts and where its limits are
- **Every CoinGecko endpoint** and what it's used for
- **The full backtest** with every strategy's numbers

---

## 🧠 How a read is made

```
Deepest Solana pool  ->  300 candles per timeframe (CoinGecko onchain OHLCV)
        |
276 strategies vote  ->  Buy / Sell / stay out
        |
Score per timeframe  ->  (buy - sell) / (buy + sell), from -1 to +1
        |                +0.15 or more = Buy, -0.15 or less = Sell, else Neutral
        |
Overall read         ->  1d 35% + 4h 30% + 1h 20% + 15m 15%
                         3+ timeframes read, all pointing the same way = Strong
```

- **32 strategy families:** trend, momentum, moving averages, oscillators, mean reversion, breakouts, volatility, volume, VWAP, Ichimoku, Fibonacci, pivots, divergences, harmonics, Wyckoff, smart money concepts, candle and chart patterns, price action, scalping, statistical and memecoin setups
- **No guessing:** a timeframe with fewer than 60 candles shows as not enough history
- **Not a forecast:** a read describes what the strategies see in the price history now

---

## 🦎 How the CoinGecko API is used

All calls run on the server; the API key never reaches the browser. "Data by CoinGecko API" appears wherever the data is shown.

| Endpoint | Used for |
|---|---|
| `/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}` | Candles for every read, chart, signal arrow and the backtest |
| `/onchain/networks/solana/trending_pools` | Trending list |
| `/onchain/networks/solana/tokens/{mint}/pools` | A token's deepest pool, age and logo |
| `/onchain/networks/solana/pools/{pool}` | Reading a pool address from a DexScreener or GeckoTerminal link; distinct wallets that traded it (`unique_traders`) for Check before buying |
| `/onchain/networks/solana/pools?sort=h24_volume_usd_desc` | DEX share: the 200 busiest pools |
| `/onchain/search/pools` | Token search |
| `wss://stream.coingecko.com/v1` (`OnchainNewToken`) | Live launches: new tokens and graduations as they happen |
| `/onchain/networks/solana/pools/{pool}/liquidity_events` | Live launches: liquidity pulled out of a new pool |
| `/onchain/networks/solana/new_pools` | Launchpads: launch pace from the newest pools on every DEX; Live launches: fallback when the stream can't be reached |
| `/onchain/pools/megafilter` | Screener, Fresh and safe, Launchpads (each launchpad is its own DEX id), Stock memes (`quote_token_preset=rwa_stock`) |
| `/onchain/networks/solana/tokens/{mint}/info` | Safety: GeckoTerminal score, authorities, honeypot flag, holders |
| `/onchain/networks/solana/tokens/{mint}/top_holders` | The 10 largest real wallets |
| `/onchain/networks/solana/tokens/{mint}/holders_chart` | Holder growth |
| `/onchain/networks/solana/tokens/multi/{mints}` | Wallet holdings, launchpad survival |
| `/onchain/networks/solana/tokens/{mint}/top_traders` | Smart money |
| `/onchain/wallets/{address}/pnl`, `/balances`, `/onchain/networks/solana/wallets/{address}/trades` | Smart money wallet view |
| `/onchain/networks/solana/wallets/{address}/transfers` | Insider wallets: 30 days of moves |
| `/coins/{id}/supply_breakdown` | Insider wallets: who holds the non-circulating supply |
| `/derivatives/underlyings` | Futures: open interest, funding and volume |
| `/onchain/categories`, `/onchain/categories/{id}/pools` | Narratives |
| `/coins/markets` | Top volume, Sectors, Stocks, Distance from high, Supply and dilution, prices |
| `/coins/categories/list` | Stock memes: finding CoinGecko's tokenized stock, gold and issuer categories |
| `/coins/top_gainers_losers` | Gainers and Losers |
| `/coins/list?include_platform=true` | Mapping coins to Solana mints and their home chain |
| `/coins/list/new`, `/coins/{id}` | New on CoinGecko |
| `/search`, `/search/trending` | Matching a cashtag to the right coin; Most searched |
| `/insights`, `/news` | Solana AI briefing, token news and news on the chart |
| `/companies/public_treasury/solana`, `/entities/list`, `/public_treasury/{id}`, `/transaction_history`, `/holding_chart` | SOL treasuries |
| `/coins/solana/market_chart` | SOL price lines |
| `/global`, `/global/fear_and_greed_chart` | Compass Daily: the Fear & Greed Index today and over 30 days |

---

## 🟣 How Solana is used

- **Onchain prices:** every price, candle and liquidity figure comes from Solana DEX pools (Raydium, Orca, Meteora, PumpSwap and others) through CoinGecko
- **Launchpads:** Pump.fun, LetsBonk, StonkFun, Bags.fm, Meteora DBC and Moonshot read as their own DEXes
- **Tokenized stocks:** SPL tokens, read on their Solana pools by mint; Stock memes lists the tokens whose liquidity is paired with them
- **Solana RPC:** wallet balances (`getBalance`, `getTokenAccountsByOwner` for SPL Token and Token-2022) and stablecoin supply (`getTokenSupply`)
- **Real holders:** pools and program vaults are recognised because their addresses sit off the ed25519 curve
- **Jupiter:** trades run through the embedded Jupiter Plugin swap, routed across Solana DEXes and signed in the user's own wallet; Compass never holds funds and takes no fee
- **Wallet connect:** Phantom, Solflare and Backpack through their standard `connect()` API, used only to read the address

---

## 🔬 Backtest

- **276 strategies on 19 Solana tokens:** majors, DeFi, infrastructure and memecoins, on 1h and 4h candles from CoinGecko onchain data
- **Honest testing:** own stop and target per strategy, trend filter, no look-ahead
- **Out of sample:** first 70% and last 30% of every series compared; robust only if significance and consistency tests pass too
- **Results by family** and every single strategy in a sortable table
- **The read itself:** how often Compass Buy and Sell reads were right against the base rate
- **Real candles only:** series without enough data are left out and listed

Full results on the [Docs page](https://talons-compass.vercel.app/docs#backtest).

---

## 🛡️ Engineering and security

- **The API key never leaves the server:** every CoinGecko call, the WebSocket included, runs in a server route; nothing in the browser bundle or any response carries it
- **CDN caching on every route:** each API route sets a cache time that fits how fast its data moves, from 30 seconds for live data to 30 minutes for slow lists like holder growth and dilution, so CoinGecko is asked once and every visitor shares the answer
- **Staged trading caught five ways:** volume over 50 times liquidity, over $1M per trading wallet, $50K or more from five wallets or fewer, a pool under a week old that fewer than 50 wallets trade for $50K or more, or a price up 500 times in a day; in the Screener and Fresh and safe, this week's tokens that share a name with another mint are flagged as copycats. Flagged pools never rank
- **Fake liquidity caught:** a pool under 30 days old whose $250K+ liquidity is 80% or more of the token's whole value holds nearly all the supply, so its liquidity is the token pricing itself; the safety check fails it and calls its price impact unreliable
- **No disguised names:** direction overrides and invisible characters are stripped from every name CoinGecko returns, so a token can't show "NO DEAL" while its name is spelled backwards
- **No thundering herd:** heavy lists (Direction, Launchpads, Daily, Fresh and safe, Narratives and others) run once per server instance however many visitors ask at the same moment, and the CDN serves a stale copy for up to six hours while one request refreshes it, so a quiet site never makes the next visitor wait or time out
- **Rate limits handled:** a CoinGecko 429 is retried twice after a short wait (Retry-After honored, never more than 2.5 seconds), so a burst of visitors doesn't turn into error pages
- **Hardened routes:** the logo proxy only fetches CoinGecko and GeckoTerminal images (https, default port, redirects re-checked, size capped, raster only); the MCP server limits batches to 10 calls and returns generic errors
- **Security headers:** `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` and HSTS on every page
- **Extension:** Manifest V3, cards built from text nodes only (no HTML from the network), one host permission for its own API, and nothing but the symbols and addresses it finds is ever sent
- **Honest empty states:** when CoinGecko has no data for something, the page says so; nothing is filled in

---

## 📁 Project structure

```
app/            pages (Next.js App Router) and app/api/* server routes
lib/            CoinGecko data layer (cg.ts), read engine (direction.ts, read.ts),
                one module per tool (launchpads.ts, check.ts, flip.ts, ...)
lib/strategies  the 276 strategies
components/     chart, flip prices, tools menu and shared UI
extension/      the Chrome extension (Manifest V3)
scripts/        backtest.ts, which writes data/backtest.json
data/           backtest results shown on /docs
```

---

## 🧪 Run it locally

You need Node.js 18.17 or newer and a CoinGecko API key. The Analyst plan or higher is needed for the onchain megafilter, top traders and holder data (the hackathon's complimentary Analyst key works).

```bash
git clone https://github.com/muammeryldrm42/talons-compass.git
cd talons-compass
npm install
cp .env.example .env.local    # then put your key in COINGECKO_API_KEY
npm run dev                   # opens on http://localhost:3000
```

- **Environment:** `COINGECKO_API_KEY` is required and stays on the server; it is never sent to the browser. `SOLANA_RPC_URL` is optional: the public Solana RPC is used when it is empty, and a free Helius or other RPC is more reliable for wallet reads.
- **Production build:** `npm run build` then `npm start`.
- **Backtest:** `npm run backtest` replays every strategy and rewrites `data/backtest.json`, which the Docs page shows.
- **MCP server:** while the app runs, AI agents can connect to `http://localhost:3000/api/mcp`.
- **Browser extension:** open `chrome://extensions`, turn on Developer mode, choose "Load unpacked" and pick the `extension/` folder. To point it at your local app, put `http://localhost:3000` in the Server field of its settings.

---

## 🔒 Principles and privacy

- **Real data only:** every number comes from CoinGecko, Solana RPC or DefiLlama; missing data is said, never guessed
- **Safety first:** fake volume, one-sided trading, active authorities and honeypot flags show wherever a token appears
- **Real holders:** pools, program vaults, burn addresses and exchanges are left out of holder figures
- **Native tokens:** a ticker maps to the Solana-native coin CoinGecko lists, never to an unlisted copy
- **No custody, no accounts:** Compass never holds funds or signs anything; watchlist and positions stay in your browser
- **Key stays on the server:** every CoinGecko call, the WebSocket included, runs server side

---

## 🏗️ Built during the hackathon

- **Engine and data:** the CoinGecko data layer, every API route, and the engine that turns votes into reads
- **Reads:** direction table, search, token page, signal arrows, news on the chart, flip prices, wallet read, map, sectors, screener, watchlist
- **New tokens:** Live launches, Fresh and safe, New on CoinGecko, Launchpads
- **Trader tools:** Flip prices, Check before buying, Position planner, Your positions, Multi chart, Smart money, AI briefing
- **Market:** Compass Daily, Most searched, Narratives, Holder growth, Supply and dilution, Insider wallets, Futures, DEX share, Distance from high, Stablecoin flows, SOL treasuries
- **Everywhere:** the meme machine, token videos, the browser extension, the MCP server, link previews, the read band and the grouped Tools menu
- **Proof:** the backtest engine and the Docs page

The strategy library (`lib/strategies`, `lib/registry.ts`, `lib/indicators.ts`) implements 276 ready-made, widely known trading strategies (Ichimoku, RSI, Wyckoff, smart money concepts and more).

---

## 🛠️ Tech stack

- **Next.js 14** and **TypeScript** on **Vercel**
- **CoinGecko Pro API:** onchain, coins, derivatives, treasuries, insights and the WebSocket stream
- **Solana RPC** and **DefiLlama** stablecoin data
- **[TradingView Lightweight Charts](https://www.tradingview.com/lightweight-charts/)** and the **[Jupiter Plugin](https://dev.jup.ag/docs/tool-kits/plugin)**
- **WebCodecs** and **[mp4-muxer](https://github.com/Vanilagy/mp4-muxer)** for token videos
- **Model Context Protocol** server over Streamable HTTP
- **Chrome extension** (Manifest V3)

---

## ⚠️ Disclaimer

Talons Compass shows what trading strategies and onchain data say right now. It does not predict prices, and passing every check is not a guarantee. New Solana tokens are high risk and most go to zero. Nothing here is financial advice. Data by [CoinGecko API](https://www.coingecko.com/en/api).

*Built for traders who want to see the whole picture before they click buy.*
