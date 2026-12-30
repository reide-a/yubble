"use client";

import { useMemo, useState } from "react";
import { TOPICS, TOPIC_COLOR, TOPIC_LABEL } from "@/lib/colors";
import type { Arrange } from "@/lib/layout";
import type { Topic, View, ViewNode } from "@/lib/types";
import { Mark, type Go } from "./bits";

export interface GroupFilter {
  arrange: Arrange;
  /** Only groups where the viewer knows someone. */
  known: boolean;
  topic: Topic | null;
  text: string;
}
export const NO_FILTER: GroupFilter = { arrange: "topic", known: false, topic: null, text: "" };

export function filterGroups(view: View, f: GroupFilter): View {
  const q = f.text.trim().toLowerCase();
  if (!f.known && !f.topic && !q) return view;
  const nodes = view.nodes.filter(
    (n) => (!f.known || n.knows) && (!f.topic || n.topic === f.topic) && (!q || n.label.toLowerCase().includes(q)),
  );
  const ids = new Set(nodes.map((n) => n.id));
  return { ...view, nodes, edges: view.edges.filter((e) => ids.has(e.a) && ids.has(e.b)) };
}

export function GroupTools({ view, filter, set }: { view: View; filter: GroupFilter; set: (f: GroupFilter) => void }) {
  const topics = TOPICS.filter((t) => view.nodes.some((n) => n.topic === t));
  return (
    <div className="tools">
      <div className="line">
        <div className="toggle" role="group" aria-label="Arrange groups">
          <button aria-pressed={filter.arrange === "topic"} onClick={() => set({ ...filter, arrange: "topic" })}>By topic</button>
          <button aria-pressed={filter.arrange === "ties"} onClick={() => set({ ...filter, arrange: "ties" })}>By shared members</button>
        </div>
        <label className="check">
          <input type="checkbox" checked={filter.known} onChange={(e) => set({ ...filter, known: e.target.checked })} />
          Only where I know someone
        </label>
      </div>
      <div className="chips" role="group" aria-label="Topic">
        <button aria-pressed={!filter.topic} onClick={() => set({ ...filter, topic: null })}>All</button>
        {topics.map((t) => (
          <button key={t} aria-pressed={filter.topic === t} onClick={() => set({ ...filter, topic: filter.topic === t ? null : t })}>
            <i className="sq" style={{ background: TOPIC_COLOR[t] }} />{TOPIC_LABEL[t]}
          </button>
        ))}
      </div>
    </div>
  );
}

type Order = "known" | "size" | "name";
const ORDER: Record<Order, (a: ViewNode, b: ViewNode) => number> = {
  known: (a, b) => b.knows! - a.knows! || b.size! - a.size! || a.label.localeCompare(b.label),
  size: (a, b) => b.size! - a.size! || a.label.localeCompare(b.label),
  name: (a, b) => a.label.localeCompare(b.label),
};

/** Every group as a list, following the same filters as the picture. */
export function Directory({ view, mine, filter, set, go }: {
  view: View;
  mine: Set<string>;
  filter: GroupFilter;
  set: (f: GroupFilter) => void;
  go: Go;
}) {
  const [order, setOrder] = useState<Order>("known");
  const [count, setCount] = useState(40);
  const list = useMemo(() => [...view.nodes].sort(ORDER[order]), [view, order]);
  return (
    <>
      <h1>Groups</h1>
      <input type="search" value={filter.text} onChange={(e) => set({ ...filter, text: e.target.value })} placeholder="Filter by name" aria-label="Filter groups by name" />
      <label className="sort">
        <span>{list.length === 1 ? "1 group" : `${list.length} groups`}</span>
        <select value={order} onChange={(e) => setOrder(e.target.value as Order)} aria-label="Sort by">
          <option value="known">People I know first</option>
          <option value="size">Largest first</option>
          <option value="name">A to Z</option>
        </select>
      </label>
      <ul className="rows">
        {list.slice(0, count).map((n) => (
          <li key={n.id}>
            <button className="row" onClick={() => go(`group:${n.id}`)}>
              <Mark id={n.id} />{n.label}
              <small>{mine.has(n.id) ? "You’re in this" : n.knows ? `You know ${n.knows}` : `About ${n.size}`}</small>
            </button>
          </li>
        ))}
      </ul>
      {!list.length && <p className="empty">No groups match. Clear a filter to see more.</p>}
      {list.length > count && <button className="quiet" onClick={() => setCount(count + 60)}>Show more</button>}
    </>
  );
}
