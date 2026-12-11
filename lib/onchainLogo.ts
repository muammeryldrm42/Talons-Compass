// Logos of brand-new Solana tokens, read onchain.
// CoinGecko adds a logo some time after launch. Until then the logo only lives in the
// token's own metadata: a Metaplex metadata account, or the metadata extension of a
// Token-2022 mint. That metadata points to a JSON file whose "image" is the logo.
import { createHash } from "node:crypto";
import { base58Decode, isOnCurve } from "@/lib/solanaAddress";

const RPC = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
const METAPLEX = "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s";
const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const JSON_MAX = 256_000;
const IMAGE_MAX = 600_000;
const TIMEOUT_MS = 4000;

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58Encode(b: Uint8Array): string {
  let n = 0n;
  for (const x of b) n = (n << 8n) | BigInt(x);
  let s = "";
  while (n > 0n) { s = ALPHABET[Number(n % 58n)] + s; n /= 58n; }
  for (const x of b) { if (x === 0) s = "1" + s; else break; }
  return s;
}

// Same as Solana's PublicKey.findProgramAddressSync
function findPda(seeds: Uint8Array[], programId: string): string | null {
  const program = base58Decode(programId);
  if (!program) return null;
  for (let bump = 255; bump >= 0; bump--) {
    const h = createHash("sha256");
    for (const s of seeds) h.update(s);
    h.update(Uint8Array.of(bump)).update(program).update("ProgramDerivedAddress");
    const addr = base58Encode(new Uint8Array(h.digest()));
    if (isOnCurve(addr) === false) return addr;
  }
  return null;
}

async function accountData(address: string): Promise<{ owner: string; data: Buffer } | null> {
  const r = await fetch(RPC, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [address, { encoding: "base64" }] }),
    signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store",
  });
  if (!r.ok) return null;
  const v = (await r.json())?.result?.value;
  if (!v?.data?.[0]) return null;
  return { owner: String(v.owner), data: Buffer.from(v.data[0], "base64") };
}

// Borsh string: u32 length, then the bytes (Metaplex pads with zero bytes)
function readStr(d: Buffer, at: number): [string, number] | null {
  if (at + 4 > d.length) return null;
  const len = d.readUInt32LE(at);
  if (len > 1000 || at + 4 + len > d.length) return null;
  return [d.subarray(at + 4, at + 4 + len).toString("utf8").replace(/\0+$/g, "").trim(), at + 4 + len];
}

function uriFromFields(d: Buffer, at: number): string | null {
  const name = readStr(d, at); if (!name) return null;
  const sym = readStr(d, name[1]); if (!sym) return null;
  const uri = readStr(d, sym[1]); if (!uri) return null;
  return uri[0] || null;
}

async function metadataUri(mint: string): Promise<string | null> {
  const m = base58Decode(mint);
  if (!m || m.length !== 32) return null;
  // Metaplex: key (1) + update authority (32) + mint (32), then name, symbol, uri
  const pda = findPda([Buffer.from("metadata"), base58Decode(METAPLEX)!, m], METAPLEX);
  const meta = pda ? await accountData(pda).catch(() => null) : null;
  if (meta && meta.owner === METAPLEX) { const u = uriFromFields(meta.data, 65); if (u) return u; }
  // Token-2022: the mint (165 bytes) + account type (1), then extensions as type (u16), length (u16), value.
  // The token metadata extension (type 19) holds update authority (32) + mint (32), then name, symbol, uri
  const acc = await accountData(mint).catch(() => null);
  if (!acc || acc.owner !== TOKEN_2022 || acc.data.length < 170) return null;
  let at = 166;
  while (at + 4 <= acc.data.length) {
    const type = acc.data.readUInt16LE(at), len = acc.data.readUInt16LE(at + 2);
    if (type === 19) return uriFromFields(acc.data.subarray(at + 4, at + 4 + len), 64);
    if (len === 0 && type === 0) break;
    at += 4 + len;
  }
  return null;
}

// Only public https hosts: no IP literals, no local names, standard port
function publicUrl(raw: string): URL | null {
  try {
    const fixed = raw.startsWith("ipfs://") ? `https://ipfs.io/ipfs/${raw.slice(7).replace(/^ipfs\//, "")}` : raw.startsWith("ar://") ? `https://arweave.net/${raw.slice(5)}` : raw;
    const u = new URL(fixed);
    if (u.protocol !== "https:" || u.port !== "" || u.username || u.password) return null;
    const h = u.hostname.toLowerCase();
    if (!h.includes(".") || /^[\d.]+$/.test(h) || h.includes(":") || /(^|\.)(localhost|local|internal)$/.test(h)) return null;
    return u;
  } catch { return null; }
}

async function readCapped(r: Response, max: number): Promise<Uint8Array | null> {
  if (Number(r.headers.get("content-length") || 0) > max) return null;
  const reader = r.body?.getReader();
  if (!reader) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { await reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.byteLength; }
  return out;
}

// Fresh IPFS files are slow or missing on some gateways (ipfs.io often times out on a new upload),
// so the file is asked from several gateways at once and the first good answer wins
const GATEWAYS = ["4everland.io", "gateway.pinata.cloud", "dweb.link", "ipfs.io"];
const RACE_MS = 8000;
function candidates(u: URL): URL[] {
  const m = u.pathname.match(/^\/ipfs\/(.+)$/) || (u.hostname.match(/^([a-z0-9]{40,})\.ipfs\./i) ? [null, u.hostname.split(".")[0] + u.pathname.replace(/^\/$/, "")] : null);
  if (!m) return [u];
  const path = String(m[1]);
  const more = GATEWAYS.map((g) => new URL(`https://${g}/ipfs/${path}`)).filter((x) => x.hostname !== u.hostname);
  return [u, ...more];
}

async function getAny(u: URL, max: number): Promise<{ type: string; body: Uint8Array } | null> {
  const list = candidates(u);
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), RACE_MS);
  try {
    return await Promise.any(list.map((c) => getPublic(c, max, stop.signal).then((r) => r || Promise.reject(new Error("no answer")))));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    stop.abort();
  }
}

// Redirects are followed by hand so every hop passes the same host check
async function getPublic(u: URL, max: number, stop?: AbortSignal): Promise<{ type: string; body: Uint8Array } | null> {
  let url: URL | null = u;
  for (let hop = 0; hop < 3 && url; hop++) {
    const signal = stop ?? AbortSignal.timeout(TIMEOUT_MS); // the race timer aborts "stop" after RACE_MS
    const r: Response = await fetch(url.toString(), { redirect: "manual", signal, cache: "no-store" });
    if (r.status >= 300 && r.status < 400) { url = publicUrl(new URL(r.headers.get("location") || "", url).toString()); continue; }
    if (!r.ok) return null;
    const body = await readCapped(r, max);
    return body ? { type: r.headers.get("content-type") || "", body } : null;
  }
  return null;
}

// The logo image of a token from its onchain metadata, or null
export async function onchainLogo(mint: string): Promise<{ type: string; body: Uint8Array } | null> {
  const uri = await metadataUri(mint).catch(() => null);
  const jsonUrl = uri ? publicUrl(uri) : null;
  if (!jsonUrl) return null;
  const j = await getAny(jsonUrl, JSON_MAX);
  if (!j) return null;
  let image: unknown = null;
  try { image = JSON.parse(new TextDecoder().decode(j.body))?.image; } catch { return null; }
  const imgUrl = typeof image === "string" ? publicUrl(image) : null;
  if (!imgUrl) return null;
  const img = await getAny(imgUrl, IMAGE_MAX);
  // Raster images only: an SVG can carry script
  if (!img || !/^image\/(png|jpe?g|webp|gif|avif)\b/i.test(img.type)) return null;
  return img;
}
