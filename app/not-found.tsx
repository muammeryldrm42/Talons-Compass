import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found | Talons Compass", robots: { index: false } };

// Shown for any address that isn't a page here, with a way back to a token read
export default function NotFound() {
  return (
    <section className="tr-head nf">
      <h1>This page isn&apos;t here</h1>
      <p className="faint">The link may be old or mistyped. Paste a token below to get its read, or go back to the start.</p>
      <form action="/check" method="get" className="nf-form">
        <input name="q" placeholder="Contract address or symbol, like WIF" aria-label="Token contract address or symbol" spellCheck={false} />
        <button type="submit" className="btn btn-ink">Check token</button>
      </form>
      <p className="nf-links">
        <Link href="/" className="btn">Direction</Link>
        <Link href="/launches" className="btn">Live launches</Link>
        <Link href="/docs" className="btn">Docs</Link>
      </p>
    </section>
  );
}
