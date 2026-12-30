"use client";

import Graph from "graphology";
import { useEffect, useRef, useState } from "react";
import Sigma from "sigma";
import { pathLine, sdfCircle } from "sigma/rendering";
import { NAVY, NEUTRAL, alpha, mix } from "@/lib/colors";
import { inside, type Point } from "@/lib/geometry";
import { groupRadius, layout, type Arrange, type Plan } from "@/lib/layout";
import type { View, ViewEdge, ViewNode } from "@/lib/types";
import { BAND_LABEL } from "./bits";

export interface Camera {
  x: number;
  y: number;
  ratio: number;
}
export interface WebControls {
  zoomIn(): void;
  zoomOut(): void;
  reset(): void;
  camera(): Camera;
  /** Lights up one group's people, or nothing. */
  highlight(group: string | null): void;
}

export interface Scene {
  view: View;
  /** The group whose color each person keeps, whatever filters are on. */
  homes: Map<string, string>;
  colors: Record<string, string>;
  names: Record<string, string>;
  arrange: Arrange;
  /** Groups the viewer belongs to, ringed on the groups page. */
  mine: Set<string>;
}

interface Props {
  scene: Scene;
  /** Where the camera was, when returning to a view. */
  camera?: Camera;
  onSelect: (kind: "person" | "group" | "topic", id: string) => void;
  controls: React.RefObject<WebControls | null>;
  /** Floats over the web. An element with the class "orgs" keeps labels clear of it. */
  children?: React.ReactNode;
}

interface Tip {
  x: number;
  y: number;
  under: boolean;
  title: string;
  lines: string[];
  groups: { id: string; name: string }[];
}

const WHITE = "#ffffff";
const TRAVEL = 560;
const ease = (t: number) => 1 - (1 - t) ** 3;
const CARD_SPACE = 236;
/** Where everyone stood in each view, so that coming back or adding someone doesn't reshuffle it. */
const remembered = new Map<string, Map<string, Point>>();

export default function GraphCanvas({ scene, camera, onSelect, controls, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const pillEls = useRef(new Map<string, HTMLButtonElement>());
  const engine = useRef<{ draw(scene: Scene, camera?: Camera): void; paint(): void; personAt(x: number, y: number): string | null } | null>(null);
  const select = useRef(onSelect);
  const [tip, setTip] = useState<Tip | null>(null);
  const [pills, setPills] = useState<{ id: string; own: boolean }[]>([]);

  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    const container = box.current!;
    const graph = new Graph();
    const font = getComputedStyle(document.body).fontFamily;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = container.clientWidth < 560;

    const sigma = new Sigma(graph, container, {
      primitives: { nodes: { shapes: [sdfCircle()] }, edges: { paths: [pathLine()] } },
      settings: {
        itemSizesReference: "screen",
        stagePadding: small ? 34 : 46,
        minEdgeThickness: 0.6,
        enableCameraRotation: false,
        enableEdgeEvents: true,
        edgePickingPadding: 4,
        minCameraRatio: 0.12,
        maxCameraRatio: 1.6,
        labelGridCellSize: small ? 120 : 80,
        labelDensity: small ? 1 : 1.6,
        // Only the dot answers to the cursor. Names never get in the way of what is behind them.
        nodePickingPadding: 2,
        nodeLabelEvents: false,
      },
      styles: {
        nodes: [
          {
            color: { attribute: "color" },
            size: { attribute: "size" },
            label: { attribute: "label" },
            labelVisibility: { attribute: "labelMode" },
            labelPosition: "below",
            labelSize: { attribute: "font" },
            labelFont: font,
            labelColor: { attribute: "ink" },
            zIndex: { attribute: "z" },
            cursor: "pointer",
          },
        ],
        edges: [
          {
            color: { attribute: "color" },
            size: { attribute: "size" },
            zIndex: { attribute: "z" },
            visibility: { attribute: "show" },
            cursor: "pointer",
          },
        ],
      } as never,
    });

    let scene: Scene | null = null;
    let plan: Plan = { points: new Map(), outlines: [], home: new Map(), pips: new Map() };
    let info = new Map<string, ViewNode>();
    let focusId: string | undefined;
    let kind = "me";
    let shapes: { id: string; own: boolean; polygon: Point[] }[] = [];
    const pillAt = new Map<string, number>();

    // Hovering eases in and out: `lit` is what is under the cursor, `focus` how
    // far the rest has faded, `glow` how bright each item currently is.
    type Lit = { nodes: Set<string>; edges: Set<string>; source: string | null; groups: Set<string> | null } | null;
    const hover: { lit: Lit; last: Lit } = { lit: null, last: null };
    let focus = 0;
    const glow = new Map<string, number>();

    let from = new Map<string, Point>();
    let began = 0;
    let moving = false;
    // False while a view is being swapped: sigma may repaint halfway through.
    let ready = false;
    let frame = 0;

    const hue = (group?: string) => (group ? scene?.colors[group] : undefined) ?? NEUTRAL;
    const spot = (id: string): Point => ({ x: graph.getNodeAttribute(id, "x"), y: graph.getNodeAttribute(id, "y") });

    /* ---- Painting behind and in front of the network ---- */

    const prepare = (canvas: HTMLCanvasElement) => {
      const { clientWidth: w, clientHeight: h } = container;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const c = canvas.getContext("2d")!;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      return c;
    };

    const halo = (c: CanvasRenderingContext2D, p: Point, r: number, color: string, strength: number) => {
      const g = c.createRadialGradient(p.x, p.y, r * 0.6, p.x, p.y, r * 2.5);
      g.addColorStop(0, alpha(color, 0.5 * strength));
      g.addColorStop(1, alpha(color, 0));
      c.fillStyle = g;
      c.beginPath();
      c.arc(p.x, p.y, r * 2.5, 0, Math.PI * 2);
      c.fill();
    };

    const ring = (c: CanvasRenderingContext2D, p: Point, r: number, color: string, width: number, dash: number[] = []) => {
      c.beginPath();
      c.arc(p.x, p.y, r, 0, Math.PI * 2);
      c.lineWidth = width;
      c.setLineDash(dash);
      c.strokeStyle = color;
      c.stroke();
      c.setLineDash([]);
    };

    const paint = () => {
      const { last } = hover;
      if (!ready || !scene || !back.current || !front.current) return;
      const c = prepare(back.current);
      const pulse = calm ? 1 : 1 + 0.14 * Math.sin(performance.now() / 260);
      const at = (p: Point) => sigma.graphToViewport(p);
      const arrive = moving ? Math.max(0, ease(Math.min((performance.now() - began) / TRAVEL, 1)) * 1.6 - 0.6) : 1;

      shapes = plan.outlines.map((o) => ({ id: o.id, own: o.own, polygon: o.polygon.map(at) }));
      for (const { id, own, polygon } of shapes) {
        const color = hue(id);
        const k = arrive * (!last ? 1 : last.groups?.has(id) ? 1 + focus * 0.5 : 1 - focus * 0.65);
        c.beginPath();
        polygon.forEach((p, i) => {
          const q = polygon[(i + 1) % polygon.length];
          const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
          if (i) c.quadraticCurveTo(p.x, p.y, m.x, m.y);
          else c.moveTo(m.x, m.y);
        });
        c.closePath();
        c.fillStyle = alpha(color, (own ? 0.11 : 0.06) * k);
        c.fill();
        // Groups you aren't in are dashed: you see them only through people you know.
        c.setLineDash(own ? [] : [5, 5]);
        c.lineWidth = own ? 1.6 : 1.2;
        c.strokeStyle = alpha(color, (own ? 0.5 : 0.42) * k);
        c.stroke();
        c.setLineDash([]);
      }

      graph.forEachEdge((e, a, s, t) => {
        const [p, q] = [at(spot(s)), at(spot(t))];
        const dim = !last || last.edges.has(e) ? 1 : 1 - focus * 0.8;
        if (a.dashed) {
          c.beginPath();
          c.moveTo(p.x, p.y);
          c.lineTo(q.x, q.y);
          c.setLineDash([4, 5]);
          c.lineWidth = 1.4;
          c.strokeStyle = alpha(a.base, 0.6 * dim * arrive);
          c.stroke();
          c.setLineDash([]);
        }
        const g = Math.max((glow.get(e) ?? 0) * a.shine, a.rest * (1 - focus));
        if (g < 0.02) return;
        c.save();
        c.lineCap = "round";
        c.shadowColor = alpha(a.base, 0.9 * g);
        c.shadowBlur = 32 * g * pulse;
        c.strokeStyle = alpha(a.base, 0.34 * g * pulse);
        c.lineWidth = sigma.scaleSize(a.size) + 7 * g;
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(q.x, q.y);
        c.stroke();
        c.restore();
      });
      graph.forEachNode((n, a) => {
        const g = Math.max(glow.get(n) ?? 0, a.rest * (1 - focus * 0.5));
        if (g > 0.02) halo(c, at(spot(n)), sigma.scaleSize(a.size), a.base, g * pulse);
      });

      const f = prepare(front.current);
      graph.forEachNode((n, a) => {
        const p = at(spot(n));
        const r = sigma.scaleSize(a.size);
        const seen = !last || last.nodes.has(n) ? 1 : 1 - focus * 0.8;
        const node = info.get(n)!;
        if (node.kind === "group") {
          if (scene!.mine.has(n)) ring(f, p, r + 2.5, alpha(NAVY, seen), 2);
          if (node.knows && r > 6) {
            f.fillStyle = alpha(WHITE, seen);
            f.font = `700 ${Math.min(r * 1.05, 15)}px ${font}`;
            f.textAlign = "center";
            f.textBaseline = "middle";
            f.fillText(String(node.knows), p.x, p.y + 0.5);
          }
          return;
        }
        if (node.rel === "waiting" && n !== focusId) ring(f, p, r, alpha(a.base, seen), 1.8, [3, 2.5]);
        if (kind === "person" && n === focusId) {
          ring(f, p, r + 5, alpha(a.base, seen), 3);
          ring(f, p, r + 11, alpha(a.base, 0.35 * seen), 2);
        }
        const reach = n === focusId ? r + 11 : r + 1;
        const pips = plan.pips.get(n) ?? [];
        pips.slice(0, 7).forEach((g, i) => {
          const angle = -Math.PI / 3 + i * (n === focusId ? 0.42 : 0.8);
          const s = (node.rel === "other" ? 2.4 : 3.8) * (n === focusId ? 1.3 : 1);
          f.beginPath();
          f.arc(p.x + Math.cos(angle) * reach, p.y + Math.sin(angle) * reach, s, 0, Math.PI * 2);
          f.fillStyle = alpha(hue(g), seen);
          f.fill();
          f.lineWidth = 1.4;
          f.strokeStyle = WHITE;
          f.stroke();
        });
      });
      placePills(at);
    };

    /** Each name goes just outside its bubble, on whichever side covers nobody you know. */
    const placePills = (at: (p: Point) => Point) => {
      const { clientWidth: w, clientHeight: h } = container;
      type Rect = { l: number; r: number; t: number; b: number };
      const middle = at(plan.points.get(focusId && plan.points.has(focusId) ? focusId : "me") ?? { x: 0, y: 0 });
      const people = kind === "groups" ? [] : [...info.values()].map((n) => {
        const a = graph.getNodeAttributes(n.id);
        const p = at(spot(n.id));
        const r = sigma.scaleSize(a.size);
        const named = n.rel !== "other" || n.id === focusId;
        const half = named ? Math.max(r, n.label.length * 3.1) : r;
        const central = n.rel === "me" || n.id === focusId;
        return { l: p.x - half, r: p.x + half, t: p.y - r, b: p.y + r + (named ? 17 : 0), cost: central ? 400 : named ? 90 : 12 };
      });
      const taken: Rect[] = [];
      const card = container.parentElement!.querySelector(".orgs");
      if (card) {
        const [o, k] = [container.getBoundingClientRect(), card.getBoundingClientRect()];
        const s = o.width / w || 1;
        taken.push({ l: (k.left - o.left) / s, r: (k.right - o.left) / s, t: (k.top - o.top) / s, b: (k.bottom - o.top) / s });
      }
      const hits = (a: Rect, b: Rect) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
      for (const { id, own, polygon } of [...shapes].sort((a, b) => Number(b.own) - Number(a.own))) {
        const el = pillEls.current.get(id);
        if (!el || !polygon.length) continue;
        const [pw, ph] = [el.offsetWidth, el.offsetHeight];
        const mid = { x: polygon.reduce((s, p) => s + p.x, 0) / polygon.length, y: polygon.reduce((s, p) => s + p.y, 0) / polygon.length };
        const out = kind === "groups" ? -Math.PI / 2 : Math.atan2(mid.y - middle.y, mid.x - middle.x);
        let best = { cost: Infinity, x: 0, y: 0, i: 0 };
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const d = { x: Math.cos(a), y: Math.sin(a) };
          let edge = polygon[0];
          let far = -Infinity;
          for (const p of polygon) {
            const v = (p.x - mid.x) * d.x + (p.y - mid.y) * d.y;
            if (v > far) [far, edge] = [v, p];
          }
          // Sits across the outline, like a tab.
          const raw = { x: edge.x + d.x * (pw / 2 - 12), y: edge.y + d.y * (ph / 2 - 2) };
          const y = Math.min(Math.max(raw.y, ph / 2 + 4), h - ph / 2 - 4);
          // The zoom buttons take up the top right on phones and the bottom right elsewhere.
          const besideButtons = container.clientWidth < 700 ? y < 215 : y > h - 215;
          const x = Math.min(Math.max(raw.x, pw / 2 + 6), w - pw / 2 - (besideButtons ? 60 : 6));
          const rect = { l: x - pw / 2 - 3, r: x + pw / 2 + 3, t: y - ph / 2 - 2, b: y + ph / 2 + 2 };
          let cost = Math.abs(Math.atan2(Math.sin(a - out), Math.cos(a - out))) * 9 + (Math.abs(raw.x - x) + Math.abs(raw.y - y)) * 0.6;
          for (const p of people) if (hits(rect, p)) cost += p.cost;
          for (const t of taken) if (hits(rect, t)) cost += 190;
          for (const s of shapes) if (s.id !== id && inside({ x, y }, s.polygon)) cost += 30;
          if (pillAt.get(id) === i) cost -= 14;
          if (cost < best.cost) best = { cost, x, y, i };
        }
        pillAt.set(id, best.i);
        taken.push({ l: best.x - pw / 2, r: best.x + pw / 2, t: best.y - ph / 2, b: best.y + ph / 2 });
        el.style.transform = `translate(${Math.round(best.x - pw / 2)}px, ${Math.round(best.y - ph / 2)}px)`;
        const { last } = hover;
        const asked = !!last?.groups?.has(id);
        // A lesser group's name steps aside rather than cover a person's.
        const crowded = !own && best.cost > 95 && !asked;
        el.style.opacity = String(crowded ? 0 : !last || asked ? 1 : 1 - focus * 0.75);
        el.style.pointerEvents = crowded ? "none" : "";
        if (crowded) taken.pop();
      }
    };

    /* ---- One loop drives both movement and hover ---- */

    const tint = () => {
      const { lit, last } = hover;
      graph.updateEachNodeAttributes((n, a) => {
        const fade = !last || last.nodes.has(n) ? 0 : focus * 0.8;
        a.color = mix(a.fill, WHITE, fade);
        a.ink = mix(a.text, WHITE, fade);
        const node = info.get(n)!;
        const named = lit?.nodes.has(n) && (lit.source === n || node.kind === "group" || node.rel !== "other" || lit.source === null);
        a.labelMode = named ? "visible" : a.mode;
        return a;
      }, { attributes: ["color", "ink", "labelMode"] });
      graph.updateEachEdgeAttributes((e, a) => {
        const on = last?.edges.has(e);
        a.color = on ? mix(a.line, a.base, focus * a.shine) : mix(a.line, WHITE, focus * 0.8);
        a.size = a.width + (on ? 1.6 * focus * a.shine : 0);
        a.show = on && !a.dashed ? "visible" : a.shown;
        return a;
      }, { attributes: ["color", "size", "show"] });
    };

    const tick = (now: number) => {
      frame = 0;
      const { lit } = hover;
      let busy = false;
      if (moving) {
        const t = calm ? 1 : Math.min((now - began) / TRAVEL, 1);
        const k = ease(t);
        graph.updateEachNodeAttributes((id, a) => {
          const [s, g] = [from.get(id)!, plan.points.get(id)!];
          a.x = s.x + (g.x - s.x) * k;
          a.y = s.y + (g.y - s.y) * k;
          return a;
        }, { attributes: ["x", "y"] });
        moving = t < 1;
        busy = moving;
      }
      const goal = lit ? 1 : 0;
      const rate = calm ? 1 : 0.17;
      const before = focus;
      focus = Math.abs(goal - focus) < 0.01 ? goal : focus + (goal - focus) * rate;
      for (const id of new Set([...glow.keys(), ...(lit ? [...lit.nodes, ...lit.edges] : [])])) {
        const want = !lit ? 0 : lit.edges.has(id) ? 1 : lit.nodes.has(id) ? (lit.source === id || lit.edges.size === 1 ? 1 : 0.45) : 0;
        const v = glow.get(id) ?? 0;
        const next = Math.abs(want - v) < 0.01 ? want : v + (want - v) * rate;
        if (next) glow.set(id, next);
        else glow.delete(id);
        busy ||= next !== want;
      }
      if (focus !== before || busy) tint();
      if (!hover.lit && focus === 0) hover.last = null;
      paint();
      // Keep going while something is lit, so the glow can breathe.
      if (busy || focus !== goal || (lit && !calm)) wake();
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const outlinesAround = (ids: string[]) => new Set(plan.outlines.filter((o) => ids.some((id) => o.members.includes(id))).map((o) => o.id));
    const light = (nodes: string[], edges: string[], source: string | null, groups: Set<string>) => {
      hover.lit = hover.last = { nodes: new Set(nodes), edges: new Set(edges), source, groups };
      tint();
      wake();
    };
    const unlight = () => {
      hover.lit = null;
      setTip(null);
      wake();
    };

    const named = (ids: string[]) => ids.map((id) => ({ id, name: scene!.names[id] ?? id }));
    const times = (n: number) => `${n.toFixed(1).replace(/\.0$/, "")}× more people in common than chance`;

    const describe = (n: ViewNode): Pick<Tip, "lines" | "groups"> => {
      if (n.kind === "group") {
        const near = graph
          .mapEdges(n.id, (_e, a, s, t) => ({ id: s === n.id ? t : s, lift: a.lift as number }))
          .sort((a, b) => b.lift - a.lift)
          .slice(0, 4);
        return {
          lines: [`About ${n.size} members`, ...(n.knows ? [`You know ${n.knows}`] : []), ...(near.length ? ["Most connected with"] : [])],
          groups: named(near.map((x) => x.id)),
        };
      }
      const mine = new Set(scene!.view.bubbles.filter((b) => b.own).map((b) => b.id));
      if (n.tie) return { lines: [BAND_LABEL[n.tie.band], ...n.tie.reasons], groups: named((n.groups ?? []).filter((g) => kind !== "me" || !mine.has(g))) };
      const groups = n.groups ?? scene!.view.bubbles.filter((b) => b.members.includes(n.id)).map((b) => b.id);
      if (n.rel === "waiting") return { lines: [n.joined ? "Waiting for them to confirm" : "Hasn’t joined yet"], groups: named(groups) };
      return { lines: n.joined === false ? ["Not joined yet"] : ["You haven’t said you know them"], groups: named(groups) };
    };

    /** Puts the card on the far side of a person from the middle, so it never covers the line between. */
    const card = (id: string, title: string, about: Pick<Tip, "lines" | "groups">) => {
      const { clientWidth: w, clientHeight: h } = container;
      const p = sigma.graphToViewport(spot(id));
      const r = sigma.scaleSize(graph.getNodeAttribute(id, "size"));
      const mid = kind === "groups" ? { x: w / 2, y: h / 2 } : graph.hasNode("me") ? sigma.graphToViewport(spot("me")) : { x: w / 2, y: h };
      const tall = 48 + (about.lines.length + about.groups.length) * 20;
      let under = p.y > mid.y;
      if (under && p.y + r + tall + 22 > h) under = false;
      else if (!under && p.y - r - tall < 0) under = true;
      setTip({ x: Math.min(Math.max(p.x, 135), w - 135), y: under ? p.y + r + 24 : p.y - r - 12, under, title, ...about });
    };

    // After a view changes, whatever lands under a resting cursor should not
    // light up: wait until the cursor moves.
    let armed = false;
    let pending: (() => void) | null = null;
    const point = (run: () => void) => {
      if (armed) run();
      else pending = run;
    };
    const arm = () => {
      if (armed || moving) return;
      armed = true;
      pending?.();
      pending = null;
    };
    container.addEventListener("mousemove", arm);
    const leave = () => {
      pending = null;
      unlight();
    };

    sigma.on("enterNode", ({ node }) => point(() => {
      if (!graph.hasNode(node)) return;
      const n = info.get(node)!;
      // Pointing at yourself shows the people you know, not everyone in your groups.
      const edges = graph.edges(node).filter((e) => n.rel !== "me" || !graph.getEdgeAttribute(e, "faint"));
      light([node, ...edges.map((e) => graph.opposite(node, e))], edges, node, n.kind === "group" ? new Set([`topic:${n.topic}`]) : outlinesAround([node]));
      if (n.rel !== "me") card(node, n.label, describe(n));
    }));
    sigma.on("leaveNode", leave);
    sigma.on("enterEdge", ({ edge }) => point(() => {
      if (!graph.hasEdge(edge)) return;
      const [s, t] = graph.extremities(edge);
      const [a, b] = [info.get(s)!, info.get(t)!];
      light([s, t], [edge], null, a.kind === "group" ? new Set() : outlinesAround([s, t]));
      const other = a.rel === "me" ? b : b.rel === "me" ? a : null;
      if (other) card(other.id, `You and ${other.label}`, describe(other));
      else card(s, `${a.label} and ${b.label}`, { lines: [a.kind === "group" ? times(graph.getEdgeAttribute(edge, "lift")) : "Connected"], groups: [] });
    }));
    sigma.on("leaveEdge", leave);
    sigma.on("clickNode", ({ node }) => {
      const n = info.get(node);
      if (n && node !== focusId) select.current(n.kind, node);
    });
    sigma.on("clickEdge", ({ edge }) => {
      const [s, t] = graph.extremities(edge);
      const other = s === "me" ? t : t === "me" ? s : null;
      if (other && other !== focusId) select.current("person", other);
    });
    sigma.on("afterRender", paint);

    controls.current = {
      zoomIn: () => void sigma.getCamera().zoomIn(),
      zoomOut: () => void sigma.getCamera().zoomOut(),
      reset: () => void sigma.getCamera().reset(),
      camera: () => {
        const { x, y, ratio } = sigma.getCamera().getState();
        return { x, y, ratio };
      },
      highlight: (group) => {
        if (!group || !scene) return unlight();
        const ids = scene.view.bubbles.find((b) => b.id === group)?.members ?? [...info.values()].filter((n) => n.groups?.includes(group)).map((n) => n.id);
        if (ids.length) light(ids, [], null, new Set([group]));
      },
    };

    /* ---- Loading a view ---- */

    const draw = (next: Scene, start?: Camera) => {
      ready = false;
      armed = false;
      pending = null;
      scene = next;
      const { view } = next;
      hover.lit = hover.last = null;
      focus = 0;
      glow.clear();
      pillAt.clear();
      setTip(null);
      [kind, focusId] = view.focus.split(":");
      const { clientWidth: w, clientHeight: h } = container;
      const inset = container.parentElement!.querySelector(".orgs") && w > 760 ? CARD_SPACE : 0;
      const shape = (w - inset) / Math.max(h, 1);
      const memory = `${view.focus} ${shape.toFixed(1)}`;
      plan = layout(view, shape, next.homes, next.arrange, remembered.get(memory));
      if (kind === "me" || kind === "person") remembered.set(memory, new Map([...(remembered.get(memory) ?? []), ...plan.points]));
      info = new Map(view.nodes.map((n) => [n.id, n]));
      setPills(plan.outlines.map(({ id, own }) => ({ id, own })));

      const all = [...plan.points.values(), ...plan.outlines.flatMap((o) => o.polygon)];
      const xs = all.map((p) => p.x);
      const ys = all.map((p) => p.y);
      const [x0, x1, y0, y1] = [Math.min(...xs) - 6, Math.max(...xs) + 6, Math.min(...ys) - 6, Math.max(...ys) + 6];
      const unit = Math.min((w - inset) / (x1 - x0), h / (y1 - y0));
      const scale = Math.min(Math.max(unit / 1.55, 0.6), 1.15);
      const page = kind === "person";

      // Strangers stay unnamed until you zoom in or point at them.
      sigma.setSetting("labelRenderedSizeThreshold", kind === "groups" ? 12.5 : 5.4 * scale);
      sigma.setSetting("labelGridCellSize", kind === "groups" ? 135 : small ? 120 : 80);
      const own = view.panel.kind === "person" ? view.panel.groups : [];
      const signature = (own.find((g) => g.topic !== "saybrook") ?? own[0])?.id;

      const nodeLook = (n: ViewNode) => {
        const base = n.rel === "me" ? NAVY : n.kind === "group" ? hue(n.id) : hue(n.id === focusId && page ? signature : plan.home.get(n.id));
        const text = "#12294a";
        if (n.kind === "group")
          return { base, fill: n.knows ? base : mix(base, WHITE, 0.62), text: n.knows ? text : "#40536e", size: groupRadius(n.size!) * unit * 0.9, font: n.knows ? 12.5 : 11, mode: "auto", z: n.knows ? 2 : 1, rest: 0 };
        // On someone else's page they are the centre of attention, and you are one of their people.
        if (page && n.id === focusId) return { base, fill: base, text, size: 25 * scale, font: small ? 16 : 19, mode: "visible", z: 6, rest: 0.8 };
        if (n.rel === "me") return { base, fill: NAVY, text, size: (page ? 10 : 19) * scale, font: page ? 13 : 15, mode: "visible", z: 5, rest: page ? 0.25 : 0.55 };
        const big = n.id === focusId;
        if (n.rel === "known") {
          const s = page ? 0.25 : (n.tie?.score ?? 0);
          return { base, fill: base, text, size: (big ? 17 : 6.5 + 8 * s) * scale, font: small ? 11 : 12.5, mode: big ? "visible" : "auto", z: 3 + s, rest: !page && s >= 0.6 ? 0.45 : 0 };
        }
        if (n.rel === "waiting") return { base, fill: WHITE, text: "#40536e", size: (big ? 17 : 6.6) * scale, font: small ? 11 : 12, mode: "auto", z: 2, rest: 0 };
        return { base, fill: big ? base : mix(base, WHITE, n.joined ? 0.5 : 0.7), text: "#40536e", size: (big ? 17 : 4.2) * scale, font: 11.5, mode: big ? "visible" : "auto", z: big ? 4 : 1, rest: 0 };
      };

      const edgeLook = (e: ViewEdge) => {
        const plain = { shine: 1, rest: 0, shown: "visible", faint: false, dashed: false, lift: 0 };
        if (e.kind === "related") {
          // Hundreds of lines at once would be a tangle, so only the strongest show until you point at a group.
          const strong = next.arrange === "ties" && e.lift! >= 3;
          return { ...plain, base: "#3f5f97", line: "#d3dce9", width: 0.8 + Math.min(e.lift!, 8) * 0.35, z: 0, shown: strong ? "visible" : "hidden", lift: e.lift! };
        }
        if (e.kind === "waiting") return { ...plain, base: "#6d84ab", line: WHITE, width: 1, z: 0, shown: "hidden", dashed: true, shine: 0.3 };
        if (e.kind === "shared")
          return { ...plain, base: NEUTRAL, line: "#e0e7f1", width: 0.7, z: 0, shown: kind === "me" ? "hidden" : "visible", faint: true, shine: 0.3 };
        const other = e.a === "me" ? e.b : e.b === "me" ? e.a : null;
        const theirs = e.a === focusId ? e.b : e.b === focusId ? e.a : null;
        if (page) {
          if (theirs) {
            const base = theirs === "me" ? NAVY : hue(plan.home.get(theirs));
            return { ...plain, base, line: mix(base, WHITE, 0.25), width: 3 * scale, z: 3, rest: 0.2 };
          }
          return { ...plain, base: other ? NAVY : NEUTRAL, line: "#dfe6f0", width: 0.8, z: 1 };
        }
        const tie = other ? info.get(other)?.tie : null;
        if (tie) {
          const base = hue(plan.home.get(other!));
          return { ...plain, base, line: mix(base, WHITE, 0.42 - tie.score * 0.25), width: (1.2 + 6 * tie.score) * scale, z: 2 + tie.score, rest: tie.band === "strong" ? 0.35 : 0 };
        }
        const [ha, hb] = [plan.home.get(e.a), plan.home.get(e.b)];
        const base = ha && ha === hb ? hue(ha) : NEUTRAL;
        return { ...plain, base, line: mix(base, WHITE, 0.72), width: 0.9, z: 1 };
      };

      graph.clearEdges();
      graph.forEachNode((n) => void (info.has(n) || graph.dropNode(n)));
      from = new Map();
      const origin = plan.points.get(focusId ?? "me") ?? { x: 0, y: 0 };
      for (const n of view.nodes) {
        const at = graph.hasNode(n.id) ? spot(n.id) : origin;
        from.set(n.id, at);
        const look = nodeLook(n);
        graph.mergeNode(n.id, { ...at, label: n.label, ...look, color: look.fill, ink: look.text, labelMode: look.mode });
      }
      for (const e of view.edges)
        if (!graph.hasEdge(e.a, e.b)) {
          const look = edgeLook(e);
          graph.addEdge(e.a, e.b, { ...look, size: look.width, color: look.line, show: look.shown });
        }
      if (all.length) sigma.setCustomBBox({ x: [x0 - inset / unit, x1], y: [y0, y1] });
      sigma.getCamera().setState(start ?? { x: 0.5, y: 0.5, ratio: 1, angle: 0 });
      // Index the new view now; a hover frame may already be queued.
      sigma.refresh();
      ready = true;
      began = performance.now();
      moving = true;
      // A hidden tab never paints, so place everything at once there.
      if (document.hidden) tick(began + TRAVEL * 2);
      else wake();
    };

    // Full screen and rotation change the shape of the canvas, so lay it out again.
    let size = `${container.clientWidth}x${container.clientHeight}`;
    let settle = 0;
    const watcher = new ResizeObserver(() => {
      const next = `${container.clientWidth}x${container.clientHeight}`;
      if (next === size || !container.clientWidth || !container.clientHeight) return;
      size = next;
      clearTimeout(settle);
      settle = window.setTimeout(() => {
        sigma.resize();
        sigma.refresh();
        if (scene) draw(scene);
      }, 80);
    });
    watcher.observe(container);

    const personAt = (cx: number, cy: number) => {
      const o = container.getBoundingClientRect();
      const s = o.width / container.clientWidth || 1;
      const p = { x: (cx - o.left) / s, y: (cy - o.top) / s };
      return graph.findNode((n, a) => {
        const q = sigma.graphToViewport(spot(n));
        return Math.sqrt((q.x - p.x) ** 2 + (q.y - p.y) ** 2) <= sigma.scaleSize(a.size) + 2;
      }) ?? null;
    };

    engine.current = { draw, paint, personAt };
    return () => {
      watcher.disconnect();
      container.removeEventListener("mousemove", arm);
      clearTimeout(settle);
      cancelAnimationFrame(frame);
      engine.current = null;
      sigma.kill();
    };
  }, [controls]);

  useEffect(() => {
    engine.current?.draw(scene, camera);
    // The camera belongs to the view it was saved with; it should not redraw by itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);

  // Labels can only be placed once they exist and have a size.
  useEffect(() => engine.current?.paint(), [pills]);

  return (
    <div className="canvas">
      <canvas ref={back} aria-hidden />
      <div ref={box} className="network" role="img" aria-label="Your web of connections, drawn as dots and lines" />
      <canvas ref={front} aria-hidden />
      {pills.map(({ id, own }) => {
        const color = scene.colors[id] ?? NEUTRAL;
        const topic = id.startsWith("topic:");
        return (
          <button
            key={id}
            ref={(el) => {
              if (el) pillEls.current.set(id, el);
              else pillEls.current.delete(id);
            }}
            className={own ? "pill" : "pill guest"}
            style={{ background: mix(color, WHITE, own ? 0.84 : 0.93), color: mix(color, "#0b1830", 0.45) }}
            onMouseEnter={() => !topic && controls.current?.highlight(id)}
            onMouseLeave={() => !topic && controls.current?.highlight(null)}
            onClick={(e) => {
              // If the label happens to cover someone's dot, the dot wins.
              const person = e.detail ? engine.current?.personAt(e.clientX, e.clientY) : null;
              if (person) onSelect(topic ? "group" : "person", person);
              else if (topic) onSelect("topic", id.slice(6));
              else onSelect("group", id);
            }}
            disabled={scene.view.focus === `group:${id}`}
          >
            {scene.names[id] ?? id}
          </button>
        );
      })}
      {children}
      {tip && (
        <div className={tip.under ? "tip under" : "tip"} style={{ left: tip.x, top: tip.y }} role="presentation">
          <strong>{tip.title}</strong>
          {tip.lines.map((l) => <span key={l}>{l}</span>)}
          {tip.groups.map((g) => (
            <span key={g.id} className="g"><i className="sq" style={{ background: scene.colors[g.id] ?? NEUTRAL }} />{g.name}</span>
          ))}
        </div>
      )}
    </div>
  );
}
