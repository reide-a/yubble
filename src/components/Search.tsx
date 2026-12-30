"use client";

import { useEffect, useRef, useState } from "react";
import type { GroupRef, PersonRef } from "@/lib/types";
import { Mark, type Go } from "./bits";

type Results = { groups: GroupRef[]; people: PersonRef[] };

export default function Search({ go }: { go: Go }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!query.trim()) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query }),
          signal: stop.signal,
        });
        if (res.ok) setResults(await res.json());
      } catch {
        /* superseded by the next keystroke */
      }
    }, 120);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [query]);

  const close = () => {
    setQuery("");
    setResults(null);
  };
  const pick = (focus: string) => {
    close();
    go(focus);
  };
  const open = !!query.trim() && !!results;

  return (
    <div
      className="search"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        const stops = [...root.current!.querySelectorAll<HTMLElement>("input, .results button")];
        const next = stops[stops.indexOf(document.activeElement as HTMLElement) + (e.key === "ArrowDown" ? 1 : -1)];
        if (next) {
          e.preventDefault();
          next.focus();
        }
      }}
      onBlur={(e) => {
        if (!root.current?.contains(e.relatedTarget)) setResults(null);
      }}
    >
      <input
        type="search"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          if (!e.target.value.trim()) setResults(null);
        }}
        placeholder="Find a person or group"
        aria-label="Find a person or group"
      />
      {open && (
        <div className="results">
          {results.groups.map((g) => (
            <button key={g.id} onClick={() => pick(`group:${g.id}`)}><Mark id={g.id} />{g.name}</button>
          ))}
          {results.people.map((p) => (
            <button key={p.id} onClick={() => pick(`person:${p.id}`)}><i className="dot known" />{p.name}</button>
          ))}
          {!results.groups.length && !results.people.length && <p>No one by that name is listed.</p>}
        </div>
      )}
    </div>
  );
}
