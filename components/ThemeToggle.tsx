"use client";
import { useEffect, useState } from "react";

type Theme = "light" | "dark";

// One button: switches between light and dark and remembers the choice
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  }, []);

  const toggle = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("tc-theme", next); } catch { /* storage unavailable */ }
    setTheme(next);
  };

  const dark = theme === "dark";
  return (
    <button className="theme-btn" onClick={toggle} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} title={dark ? "Light mode" : "Dark mode"}>
      {dark ? (
        <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" style={{ fill: "currentColor" }} /><g style={{ stroke: "currentColor" }} strokeWidth="2" strokeLinecap="round"><path d="M12 1v3M12 20v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1 12h3M20 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></g></svg>
      ) : (
        <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" style={{ fill: "currentColor" }} /></svg>
      )}
      <span className="theme-label">{theme === null ? "Theme" : dark ? "Light" : "Dark"}</span>
    </button>
  );
}
