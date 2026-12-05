"use client";
import { useEffect, useState } from "react";

// Connection snippets for the MCP server, built from the site's own address
export function AgentConnect({ tools }: { tools: { name: string; description: string }[] }) {
  const [origin, setOrigin] = useState("https://your-compass-site");
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => { setOrigin(window.location.origin); }, []);
  const url = `${origin}/api/mcp`;

  const snippets: { key: string; label: string; code: string }[] = [
    { key: "url", label: "MCP endpoint (Streamable HTTP)", code: url },
    { key: "cc", label: "Claude Code", code: `claude mcp add --transport http talons-compass ${url}` },
    { key: "desktop", label: "Claude Desktop and other stdio clients (config JSON)", code: JSON.stringify({ mcpServers: { "talons-compass": { command: "npx", args: ["-y", "mcp-remote", url] } } }, null, 2) },
    { key: "cursor", label: "Cursor and clients that take a URL (config JSON)", code: JSON.stringify({ mcpServers: { "talons-compass": { url } } }, null, 2) },
    { key: "curl", label: "Try it with curl", code: `curl -X POST ${url} -H "content-type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_token_read","arguments":{"token":"JUP"}}}'` },
  ];

  const copy = async (k: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(k); setTimeout(() => setCopied(null), 1500); } catch { /* clipboard blocked */ }
  };

  return (
    <div>
      {snippets.map((s) => (
        <div key={s.key} className="snip">
          <div className="snip-head">
            <span>{s.label}</span>
            <button className="btn" onClick={() => copy(s.key, s.code)}>{copied === s.key ? "Copied" : "Copy"}</button>
          </div>
          <pre className="docs-code"><code>{s.code}</code></pre>
        </div>
      ))}
      <div className="sheet" style={{ marginTop: 16 }}>
        <table className="grid docs-table">
          <thead><tr><th>Tool</th><th>What it does</th></tr></thead>
          <tbody>
            {tools.map((t) => (
              <tr key={t.name}><td><code>{t.name}</code></td><td style={{ whiteSpace: "normal", textAlign: "left" }}>{t.description}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
