"use client";
import { useEffect, useState } from "react";
import { WSOL } from "@/lib/format";

// Jupiter Plugin (https://plugin.jup.ag) embedded in the page. Jupiter routes
// and sends the trade with the user's own wallet; this component only picks
// which tokens are preselected.

declare global {
  interface Window { Jupiter?: any }
}

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const TARGET = "jupiter-swap";

async function jupiterReady(timeoutMs = 10000): Promise<any | null> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (typeof window !== "undefined" && window.Jupiter?.init) return window.Jupiter;
    await new Promise((r) => setTimeout(r, 150));
  }
  return null;
}

export function TokenSwap({ mint, symbol, initialSide = "buy" }: { mint: string; symbol: string; initialSide?: "buy" | "sell" }) {
  const [side, setSide] = useState<"buy" | "sell">(initialSide);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string; tx?: string } | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      setState("loading");
      const jup = await jupiterReady();
      if (!alive) return;
      if (!jup) { setState("failed"); return; }
      // SOL trades against USDC; every other token trades against SOL
      const base = mint === WSOL ? USDC : WSOL;
      jup.init({
        displayMode: "integrated",
        integratedTargetId: TARGET,
        formProps: side === "buy"
          ? { initialInputMint: base, initialOutputMint: mint }
          : { initialInputMint: mint, initialOutputMint: base },
        onSuccess: ({ txid }: { txid: string }) => setMsg({ kind: "ok", text: `${side === "buy" ? "Bought" : "Sold"} ${symbol}.`, tx: txid }),
        onSwapError: ({ error }: { error: any }) => {
          const text = typeof error === "string" ? error : error?.message || "The swap didn't go through";
          setMsg({ kind: "err", text: `${text}.` });
        },
      });
      setState("ready");
    })();
    return () => { alive = false; };
  }, [mint, symbol, side]);

  return (
    <div className="tswap">
      <div className="seg tswap-side" role="tablist" aria-label="Trade side">
        <button role="tab" aria-selected={side === "buy"} className={side === "buy" ? "on on-buy" : ""} onClick={() => { setSide("buy"); setMsg(null); }}>Buy {symbol}</button>
        <button role="tab" aria-selected={side === "sell"} className={side === "sell" ? "on on-sell" : ""} onClick={() => { setSide("sell"); setMsg(null); }}>Sell {symbol}</button>
      </div>
      <div id={TARGET} className="tswap-frame" />
      {state === "loading" && <div className="tswap-note loading">Loading Jupiter swap</div>}
      {state === "failed" && <div className="tswap-note down">The Jupiter swap couldn&apos;t load. Check that nothing blocks plugin.jup.ag, then reload the page.</div>}
      {msg && (
        <div className={`tswap-note ${msg.kind === "ok" ? "up" : "down"}`} role="status">
          {msg.text}{" "}
          {msg.tx && <a href={`https://solscan.io/tx/${msg.tx}`} target="_blank" rel="noreferrer">View on Solscan</a>}
        </div>
      )}
      <div className="tswap-note faint">Trades are routed and sent by Jupiter with your own wallet.</div>
    </div>
  );
}
