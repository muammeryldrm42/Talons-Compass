// Plain-language summary of a read, built from rules (no AI). Long-term means
// the daily and 4 hour charts, short-term the 1 hour and 15 minute charts.
import type { TfRead, Overall, Dir } from "@/lib/direction";

const NAME: Record<string, string> = { "1d": "daily", "4h": "4 hour", "1h": "1 hour", "15m": "15 minute" };
const ORDER = ["1d", "4h", "1h", "15m"];
const LABEL: Record<Dir, string> = { bullish: "Buy", bearish: "Sell", neutral: "Neutral" };


function list(items: string[]): string {
  if (items.length <= 1) return items[0] || "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

type Lean = Dir | "mixed";

// A group leans one way when at least one chart points that way and none points the other
function lean(reads: TfRead[]): Lean | null {
  if (!reads.length) return null;
  const up = reads.some((r) => r.dir === "bullish");
  const down = reads.some((r) => r.dir === "bearish");
  return up && down ? "mixed" : up ? "bullish" : down ? "bearish" : "neutral";
}

export function readSummary(tfs: TfRead[], o: Overall): string {
  const sorted = [...tfs].sort((a, b) => ORDER.indexOf(a.tf) - ORDER.indexOf(b.tf));
  const usable = sorted.filter((r) => r.ok && r.long + r.short > 0);
  if (!usable.length) return "";

  // Sentence 1: what each timeframe says
  const parts: string[] = [];
  for (const d of ["bullish", "bearish", "neutral"] as Dir[]) {
    const names = usable.filter((r) => r.dir === d).map((r) => NAME[r.tf]);
    if (!names.length) continue;
    const many = names.length > 1;
    const subject = `the ${list(names)} chart${many ? "s" : ""}`;
    parts.push(d === "neutral" ? `${subject} ${many ? "are" : "is"} neutral` : `${subject} ${many ? "read" : "reads"} ${LABEL[d]}`);
  }
  let first = list(parts);
  first = first.charAt(0).toUpperCase() + first.slice(1) + ".";

  // Sentence 2: what it means
  const longR = usable.filter((r) => r.tf === "1d" || r.tf === "4h");
  const shortR = usable.filter((r) => r.tf === "1h" || r.tf === "15m");
  const L = lean(longR);
  const S = lean(shortR);
  const allSame = usable.every((r) => r.dir === usable[0].dir) && usable[0].dir !== "neutral";
  let second = "";
  if (allSame && usable.length >= 3) second = `${usable.length === 4 ? "All four timeframes" : "Every readable timeframe"} agree${usable.length === 4 ? "" : "s"}, so this is a strong ${LABEL[usable[0].dir]} read.`;
  else if (!L) second = "There is not enough history for the daily and 4 hour charts yet, so this read rests on short timeframes only.";
  else if (!S) second = "Only the longer timeframes can be read right now.";
  else if (L === "mixed") second = "The daily and 4 hour charts disagree, so there is no clear bigger trend.";
  else if (S === "mixed" && L !== "neutral") second = `The bigger trend points ${L === "bullish" ? "up" : "down"}, while the short-term charts disagree.`;
  else if (S === "mixed") second = "The short-term charts disagree and the bigger trend is flat, so the picture is choppy.";
  else if (L === "bullish" && S === "bearish") second = "The bigger trend points up, but the short term is pulling back.";
  else if (L === "bearish" && S === "bullish") second = "The bigger trend points down, and the short-term bounce has not changed that yet.";
  else if (L === "bullish" && S === "neutral") second = "The bigger trend points up while the short term pauses.";
  else if (L === "bearish" && S === "neutral") second = "The bigger trend points down while the short term pauses.";
  else if (L === "neutral" && S === "bullish") second = "Short-term momentum is up, but the bigger trend has not turned yet.";
  else if (L === "neutral" && S === "bearish") second = "Short-term momentum is down, but the bigger trend has not turned yet.";
  else if (L === S && L !== "neutral") second = `Short and long timeframes lean the same way, ${L === "bullish" ? "up" : "down"}.`;
  else second = "There is no clear direction on any time scale.";

  // Timeframes that could not be read
  const missing = sorted.filter((r) => !r.ok).map((r) => NAME[r.tf]);
  const third = missing.length && L && S ? ` The ${list(missing)} chart${missing.length > 1 ? "s have" : " has"} too little history to read.` : "";

  void o;
  return `${first} ${second}${third}`;
}
