// Tells wallets from program-owned addresses on Solana.
// Wallet keys (people, exchanges) are points on the ed25519 curve. Program
// derived addresses (PDAs), which hold the tokens of liquidity pools, bonding
// curves, lockers and vaults, are made to fall off the curve.
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function base58Decode(s: string): Uint8Array | null {
  let n = 0n;
  for (const c of s) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) return null;
    n = n * 58n + BigInt(i);
  }
  const bytes: number[] = [];
  while (n > 0n) { bytes.push(Number(n & 255n)); n >>= 8n; }
  for (const c of s) { if (c === "1") bytes.push(0); else break; }
  return Uint8Array.from(bytes.reverse());
}

const P = 2n ** 255n - 19n;
const D = (((-121665n * inv(121666n)) % P) + P) % P;
const SQRT_M1 = pow(2n, (P - 1n) / 4n);

function mod(a: bigint) { const r = a % P; return r >= 0n ? r : r + P; }
function pow(b: bigint, e: bigint): bigint {
  let r = 1n; b = mod(b);
  while (e > 0n) { if (e & 1n) r = (r * b) % P; b = (b * b) % P; e >>= 1n; }
  return r;
}
function inv(a: bigint) { return pow(a, P - 2n); }

// Same test as Solana's PublicKey.isOnCurve: can the 32 bytes be decompressed to a curve point?
export function isOnCurve(address: string): boolean | null {
  const b = base58Decode(address);
  if (!b || b.length !== 32) return null;
  const last = b[31];
  const xSign = (last & 0x80) !== 0;
  let y = 0n;
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(i === 31 ? last & 0x7f : b[i]);
  if (y >= P) return false;
  const y2 = mod(y * y);
  const u = mod(y2 - 1n);
  const v = mod(D * y2 + 1n);
  const v3 = mod(v * v * v);
  const v7 = mod(v3 * v3 * v);
  let x = mod(u * v3 * pow(mod(u * v7), (P - 5n) / 8n));
  const vx2 = mod(v * x * x);
  if (vx2 === u) { /* root found */ }
  else if (vx2 === mod(-u)) x = mod(x * SQRT_M1);
  else return false;
  if (x === 0n && xSign) return false;
  return true;
}
