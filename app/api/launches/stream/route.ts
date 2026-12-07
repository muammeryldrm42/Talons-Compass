import { STREAM_URL, parseEvent, subscribeMessages, pollNewest, LaunchEvent } from "@/lib/launches";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const OPEN_MS = 50_000;   // the browser reconnects after each window
const POLL_MS = 10_000;
const CONNECT_TIMEOUT_MS = 6_000;

// GET /api/launches/stream   Server-sent events with each new Solana token. The
// CoinGecko key stays on the server: the browser only ever talks to this route.
export async function GET(req: Request) {
  const key = process.env.COINGECKO_API_KEY;
  const enc = new TextEncoder();
  let closed = false;
  let ws: any = null;
  const timers: ReturnType<typeof setTimeout>[] = [];

  const stream = new ReadableStream({
    start(ctrl) {
      const send = (event: string, data: unknown) => { if (!closed) { try { ctrl.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)); } catch { /* closed */ } } };
      const finish = () => {
        if (closed) return;
        closed = true;
        timers.forEach(clearTimeout);
        try { ws?.close(); } catch { /* already closed */ }
        try { ctrl.close(); } catch { /* already closed */ }
      };
      req.signal.addEventListener("abort", finish);
      timers.push(setTimeout(finish, OPEN_MS));
      ctrl.enqueue(enc.encode("retry: 1500\n\n"));

      // Fallback: poll the newest pools for the rest of this window
      let polling = false;
      const seen = new Set<string>();
      const poll = async () => {
        if (polling || closed) return;
        polling = true;
        send("mode", { mode: "polling", every: POLL_MS / 1000 });
        const loop = async () => {
          if (closed) return;
          try {
            const list = await pollNewest();
            for (const e of list.reverse()) if (!seen.has(e.mint)) { seen.add(e.mint); send("launch", e); }
          } catch (e) { send("note", { text: String((e as Error)?.message || e) }); }
          if (!closed) timers.push(setTimeout(loop, POLL_MS));
        };
        loop();
      };

      const WS = (globalThis as any).WebSocket;
      if (!key) { send("note", { text: "COINGECKO_API_KEY is not set" }); finish(); return; }
      if (typeof WS !== "function") { poll(); return; }

      let live = false;
      timers.push(setTimeout(() => { if (!live) { try { ws?.close(); } catch { /* ignore */ } poll(); } }, CONNECT_TIMEOUT_MS));
      try {
        ws = new WS(`${STREAM_URL}?x_cg_pro_api_key=${encodeURIComponent(key)}`);
      } catch { poll(); return; }
      ws.onopen = () => { for (const m of subscribeMessages()) ws.send(m); };
      ws.onmessage = (msg: any) => {
        let j: any;
        try { j = JSON.parse(typeof msg.data === "string" ? msg.data : String(msg.data)); } catch { return; }
        if (j?.type === "ping") return;
        if (j?.type === "confirm_subscription" || j?.code === 2000) { if (!live) { live = true; send("mode", { mode: "live" }); } return; }
        const e: LaunchEvent | null = parseEvent(j);
        if (e) { if (!live) { live = true; send("mode", { mode: "live" }); } send("launch", e); }
      };
      ws.onerror = () => { if (!live) poll(); };
      ws.onclose = () => { if (!closed && !polling) poll(); };
    },
    cancel() { closed = true; timers.forEach(clearTimeout); try { ws?.close(); } catch { /* ignore */ } },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
