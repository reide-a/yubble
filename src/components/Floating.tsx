"use client";

import { useEffect, useRef, useState } from "react";
import type { GroupRef, Me } from "@/lib/types";
import { LevelPicker, Mark, type Act, type Go } from "./bits";

/** The groups of whoever the web is about, in a small card that folds away. */
export function OrgCard({ title, groups, hidden, go, highlight, footer }: {
  title: string;
  groups: GroupRef[];
  /** Ids only the viewer can see. */
  hidden?: Set<string>;
  go: Go;
  highlight: (group: string | null) => void;
  footer?: React.ReactNode;
}) {
  const [open, setOpen] = useState(() => typeof window === "undefined" || window.innerWidth > 760);
  return (
    <section className={open ? "orgs" : "orgs shut"} aria-label={title}>
      <button className="fold" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{title}</span>
        <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={open ? "M2 8l4-4 4 4" : "M2 4l4 4 4-4"} />
        </svg>
      </button>
      {open && (
        <>
          {groups.length ? (
            <ul>
              {groups.map((g) => (
                <li key={g.id}>
                  <button
                    onClick={() => go(`group:${g.id}`)}
                    onMouseEnter={() => highlight(g.id)}
                    onMouseLeave={() => highlight(null)}
                    onFocus={() => highlight(g.id)}
                    onBlur={() => highlight(null)}
                  >
                    <Mark id={g.id} />
                    <span>{g.name}{hidden?.has(g.id) && <small>Only you see this</small>}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">None listed.</p>
          )}
          {footer}
        </>
      )}
    </section>
  );
}

/** People waiting on you, people you are waiting on, and people you may know. */
export function PeopleMenu({ me, go, act }: { me: Me; go: Go; act: Act }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => void (root.current?.contains(e.target as Node) || setOpen(false));
    const escape = (e: KeyboardEvent) => void (e.key === "Escape" && setOpen(false));
    addEventListener("pointerdown", away);
    addEventListener("keydown", escape);
    return () => {
      removeEventListener("pointerdown", away);
      removeEventListener("keydown", escape);
    };
  }, [open]);
  const visit = (id: string) => {
    setOpen(false);
    go(`person:${id}`);
  };
  return (
    <div className="people" ref={root}>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        Add people
        {me.requests.length > 0 && <span className="badge" aria-label={`${me.requests.length} requests`}>{me.requests.length}</span>}
      </button>
      {open && (
        <div className="menu">
          {me.requests.length > 0 && (
            <section>
              <h2>Say they know you</h2>
              {me.requests.map((r) => (
                <div key={r.id} className="ask">
                  <button className="name" onClick={() => visit(r.id)}>{r.name}</button>
                  <LevelPicker person={r.id} name={r.name} act={act} />
                  <button className="quiet" onClick={() => act({ type: "dismiss", person: r.id })}>Don’t know them</button>
                </div>
              ))}
              <p className="hint">Your answer about how well you know someone stays with you. They see only that you’re connected.</p>
            </section>
          )}
          {me.suggestions.length > 0 && (
            <section>
              <h2>In your groups</h2>
              <ul className="rows">
                {me.suggestions.slice(0, 6).map((s) => (
                  <li key={s.id}><button className="row" onClick={() => visit(s.id)}>{s.name}<small>{s.shared.join(", ")}</small></button></li>
                ))}
              </ul>
            </section>
          )}
          {me.waiting.length > 0 && (
            <section>
              <h2>Waiting for an answer</h2>
              <ul className="rows">
                {me.waiting.map((p) => <li key={p.id}><button className="row" onClick={() => visit(p.id)}>{p.name}</button></li>)}
              </ul>
            </section>
          )}
          <p className="hint">Looking for someone else? Use the search box.</p>
        </div>
      )}
    </div>
  );
}
