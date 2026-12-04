"use client";
import type { TfRead, Overall, Dir } from "@/lib/direction";
import { MiniNeedle } from "@/components/Compass";

export interface DirResult { strategies: number; overall: Overall; timeframes: TfRead[] }
export type RowState = { status: "queued" | "loading" | "done" | "error"; data?: DirResult; error?: string };
export type Filter = "all" | Dir;

export const CALL: Record<Dir, { label: string; cls: string; color: string }> = {
  bullish: { label: "Buy", cls: "call-buy", color: "var(--buy)" },
  bearish: { label: "Sell", cls: "call-sell", color: "var(--sell)" },
  neutral: { label: "Neutral", cls: "call-neutral", color: "var(--neutral)" },
};

export const hasRead = (r?: RowState) => r?.status === "done" && (r.data?.overall.tfAvailable ?? 0) > 0;

export function TfCell({ row, tf }: { row?: RowState; tf: string }) {
  if (!row || row.status === "queued") return <span className="faint">waiting</span>;
  if (row.status === "loading") return <span className="faint loading">reading</span>;
  if (row.status === "error") return <span className="faint">-</span>;
  const r = row.data!.timeframes.find((x) => x.tf === tf);
  if (!r || !r.ok) return <span className="faint" title="Fewer than 60 candles">no data</span>;
  if (r.long + r.short === 0) return <span className="faint">no votes</span>;
  const c = CALL[r.dir];
  return (
    <span className={`call ${c.cls}`} title={`${r.long} buy, ${r.short} sell`}>
      {c.label} <span className="call-pct">{Math.round(r.strength * 100)}%</span>
    </span>
  );
}

export function OverallCell({ row }: { row?: RowState }) {
  if (!row || row.status === "queued") return <span className="faint">waiting</span>;
  if (row.status === "loading") return <span className="faint loading">reading</span>;
  if (row.status === "error") return <span className="down" title={row.error}>couldn&apos;t read</span>;
  const o = row.data!.overall;
  if (!o.tfAvailable) return <span className="faint">too new to read</span>;
  const c = CALL[o.dir];
  return (
    <div className="read">
      <MiniNeedle score={o.score} color={c.color} />
      <div className="read-text">
        <div className="read-label" style={{ color: c.color }}>{o.strong ? `Strong ${c.label.toLowerCase()}` : c.label}</div>
        <div className="read-score">{o.score >= 0 ? "+" : ""}{o.score.toFixed(2)}</div>
      </div>
    </div>
  );
}

// Timeframe tabs: one card per timeframe with its read and votes
export function TfTabs({ data, tf, onPick }: { data: DirResult; tf: string; onPick: (tf: string) => void }) {
  return (
    <div className="tfs" role="tablist" aria-label="Timeframe">
      {data.timeframes.map((r) => {
        const c = CALL[r.dir];
        const voted = r.ok && r.long + r.short > 0;
        return (
          <button key={r.tf} role="tab" aria-selected={r.tf === tf} onClick={() => onPick(r.tf)} className={`tf ${r.tf === tf ? "tf-on" : ""}`}>
            <div className="tf-name">{r.tf} candles</div>
            {voted ? (
              <>
                <div className="tf-call" style={{ color: c.color }}>{c.label}</div>
                <div className="tf-votes num">{r.long} buy, {r.short} sell</div>
              </>
            ) : (
              <div className="tf-votes" style={{ marginTop: 6 }}>{r.ok ? "No strategy voted" : `Only ${r.candles} candles, needs 60`}</div>
            )}
          </button>
        );
      })}
    </div>
  );
}

// Strategy families and strongest votes for one timeframe
export function Breakdown({ data, tf }: { data: DirResult; tf: string }) {
  const sel = data.timeframes.find((x) => x.tf === tf);
  if (!sel || !sel.ok || sel.long + sel.short === 0) {
    return <p className="muted" style={{ fontSize: 13.5 }}>No strategy votes on {tf}. Pick another timeframe to see how the strategies voted.</p>;
  }
  return (
    <div className="cols">
      <div>
        <h3 className="col-h">How each strategy family voted on {sel.tf}</h3>
        {sel.families.slice(0, 14).map((f) => {
          const tot = f.long + f.short;
          return (
            <div key={f.category} className="fam">
              <span className="fam-name">{f.label}</span>
              <div className="split" aria-label={`${f.long} buy, ${f.short} sell`}>
                <div className="b" style={{ width: `${(f.long / tot) * 100}%` }} />
                <div className="s" style={{ width: `${(f.short / tot) * 100}%` }} />
              </div>
              <span className="faint num" style={{ textAlign: "right" }}>{f.long}/{f.short}</span>
            </div>
          );
        })}
      </div>
      <div>
        <h3 className="col-h">Strongest votes on {sel.tf}</h3>
        {sel.top.map((s) => (
          <div key={s.id} className={`sig ${s.side === "long" ? "sig-buy" : "sig-sell"}`}>
            <span style={{ fontWeight: 600, color: s.side === "long" ? "var(--buy)" : "var(--sell)" }}>{s.side === "long" ? "Buy" : "Sell"}</span>{" "}
            {s.name} <span className="faint num">{Math.round(s.confidence * 100)}% confidence</span>
            {s.reason && <div className="sig-why">{s.reason}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
