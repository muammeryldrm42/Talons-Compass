# Chrome Web Store listing: Talons Compass

Upload `store/chrome-web-store.zip` (manifest.json at the top level, as the store wants). The site serves `/talons-compass-extension.zip`, which has the same files inside an `extension` folder for load unpacked.

## Store listing

**Name:** Talons Compass

**Summary (132 chars max):**
See the Compass read, safety check and smart money on any Solana token, right where you see it on X, DexScreener and more.

**Category:** Tools (Productivity also fits)

**Language:** English

**Description:**

Talons Compass puts a small colored compass mark after every $CASHTAG (in any case, like $WIF or $wif) and Solana token address you see on X, DexScreener, Birdeye, Solscan, GeckoTerminal, CoinGecko, Telegram Web, Discord and Reddit. Shortened addresses like 7xKX...9Abc get one too when they link to a token page on Solscan, Birdeye, DexScreener, GeckoTerminal, Pump.fun, Jupiter or GMGN.

Green means the Compass engine reads Buy, red means Sell, grey means Neutral. Hover the mark to open a card with:

- Price and 24 hour change
- The read on the 15 minute, 1 hour, 4 hour and daily charts, with a plain-language summary
- Safety check: GeckoTerminal score, mint and freeze authority, real top 10 wallet share
- Smart money: how many of the most profitable wallets on the token still hold it
- Liquidity and pool risk flags
- One click to open the full read on Talons Compass or to buy on Jupiter

On DexScreener, Birdeye, Solscan and GeckoTerminal token pages, a corner pill shows the read for the token you are looking at.

The toolbar button lets you search any token, shows today's Compass Daily headline and turns the marks off for the site you are on.

Only Solana-native tokens listed on CoinGecko get a mark. Look-alike tickers from other chains and unlisted copies are skipped.

All market data comes from the CoinGecko API. Not financial advice.

## Graphics

- Icon: `extension/icons/128.png`
- Small promo tile 440x280: `store/promo-small-440x280.png`
- Marquee 1400x560 (optional): `store/promo-marquee-1400x560.png`
- Screenshots 1280x800: take them with live data after the site is deployed (at least 1, up to 5)

## Privacy tab

**Single purpose:**
Show the Talons Compass market read for Solana tokens mentioned on the web pages the user visits.

**Permission justifications:**

- `storage`: saves the user's settings (which kinds of tokens to mark, sites where badges are off, server address).
- Host permission `https://compass-dusky-tau.vercel.app/*`: the extension's own API, which returns the read for a token symbol or address.
- Content scripts on x.com, twitter.com, pro.x.com, dexscreener.com, birdeye.so, solscan.io, geckoterminal.com, coingecko.com, web.telegram.org, discord.com and reddit.com: these are the sites where Solana tokens are discussed or listed. The script finds cashtags and token addresses in the page and adds a badge next to them.

**Remote code:** No. All code ships in the package.

**Data usage:** Check none of the data types. The extension sends only token symbols and addresses it finds on the page to its own API. It does not collect personally identifiable information, health, financial or authentication information, personal communications, location, web history or user activity.

Certify: not sold to third parties, not used for unrelated purposes, not used for creditworthiness.

**Privacy policy URL:** https://compass-dusky-tau.vercel.app/privacy

## Distribution

Public, all regions, free.
