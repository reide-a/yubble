"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TOPICS, TOPIC_COLOR, TOPIC_LABEL, groupColors } from "@/lib/colors";
import { chooseHomes } from "@/lib/layout";
import type { Action, ApiResponse, Topic, View } from "@/lib/types";
import { GroupColors } from "./bits";
import { OrgCard, PeopleMenu } from "./Floating";
import type { Camera, Scene, WebControls } from "./GraphCanvas";
import { Directory, GroupTools, NO_FILTER, filterGroups, type GroupFilter } from "./Groups";
import { FullIcon, NavIcon } from "./icons";
import Onboarding from "./Onboarding";
import { DataPage, PrivacyPage } from "./Pages";
import Search from "./Search";
import SidePanel from "./SidePanel";

const GraphCanvas = dynamic(() => import("./GraphCanvas"), { ssr: false });

const NAV = [
  { id: "me", label: "My web" },
  { id: "groups", label: "Groups" },
  { id: "privacy", label: "Privacy" },
  { id: "data", label: "Your data" },
];
const PAGES = ["privacy", "data"];

const readFocus = () => new URLSearchParams(location.search).get("at") ?? "me";

/** Kept on each browser history entry, so Back can return to a view as it was left. */
interface Trail {
  /** Name of the view this one was opened from. */
  from?: string;
  camera?: Camera;
}
const trail = (): Trail => (history.state?.yubble as Trail | undefined) ?? {};

function titleOf(place: string, view: View): string {
  if (place === "privacy") return "Privacy";
  if (place === "data") return "Your data";
  const p = view.panel;
  if (p.kind === "groups") return "Groups";
  if (p.kind === "person" || p.kind === "group") return p.name;
  if (p.kind === "path") return `path to ${p.target.name}`;
  return "My web";
}

/** Hides bubbles by topic, and people the viewer doesn't know. */
function filterPeople(view: View, knownOnly: boolean, hidden: Set<Topic>): View {
  const [kind, focusId] = view.focus.split(":");
  if (kind === "path" || (!knownOnly && !hidden.size)) return view;
  const bubbles = kind === "group" ? view.bubbles : view.bubbles.filter((b) => !hidden.has(b.topic));
  const inBubble = new Set(bubbles.flatMap((b) => b.members));
  // Without their group on screen, people you don't know have nothing to belong to.
  const nodes = view.nodes.filter((n) => n.id === focusId || n.rel !== "other" || (!knownOnly && inBubble.has(n.id)));
  const ids = new Set(nodes.map((n) => n.id));
  return {
    ...view,
    nodes,
    edges: view.edges.filter((e) => ids.has(e.a) && ids.has(e.b)),
    bubbles: bubbles.map((b) => ({ ...b, members: b.members.filter((m) => ids.has(m)) })),
  };
}

export default function App() {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [place, setPlace] = useState("me");
  const [here, setHere] = useState<Trail>({});
  const [error, setError] = useState(false);
  const [full, setFull] = useState(false);
  const [knownOnly, setKnownOnly] = useState(false);
  const [hidden, setHidden] = useState<Set<Topic>>(new Set());
  const [groupFilter, setGroupFilter] = useState<GroupFilter>(NO_FILTER);
  const controls = useRef<WebControls | null>(null);
  const latest = useRef(0);

  const load = useCallback(async (focus: string, action?: Action, returning = false) => {
    const turn = ++latest.current;
    try {
      const res = await fetch("/api/graph", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ focus: PAGES.includes(focus) ? "me" : focus, action }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const next = (await res.json()) as ApiResponse;
      if (turn !== latest.current) return;
      setData(next);
      setPlace(focus);
      // Changing something should not move the web, and going back restores it as it was left.
      setHere({ ...trail(), camera: action ? controls.current?.camera() : returning ? trail().camera : undefined });
      setError(false);
    } catch {
      if (turn === latest.current) setError(true);
    }
  }, []);

  useEffect(() => {
    const sync = () => void load(readFocus(), undefined, true);
    void load(readFocus());
    addEventListener("popstate", sync);
    return () => removeEventListener("popstate", sync);
  }, [load]);

  useEffect(() => {
    if (!full) return;
    const leave = () => void (document.fullscreenElement || setFull(false));
    const escape = (e: KeyboardEvent) => void (e.key === "Escape" && setFull(false));
    document.addEventListener("fullscreenchange", leave);
    addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("fullscreenchange", leave);
      removeEventListener("keydown", escape);
    };
  }, [full]);

  const toggleFull = () => {
    setFull(!full);
    // Where the browser refuses true full screen, the web still fills the window.
    if (!full) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) void document.exitFullscreen();
  };

  const go = useCallback(
    (focus: string) => {
      if (focus !== readFocus()) {
        history.replaceState({ yubble: { ...trail(), camera: controls.current?.camera() } }, "");
        history.pushState(
          { yubble: { from: data ? titleOf(place, data.view) : undefined } },
          "",
          focus === "me" ? "/" : `/?at=${encodeURIComponent(focus)}`,
        );
      }
      void load(focus);
    },
    [load, data, place],
  );
  const act = useCallback((action: Action) => load(place, action), [load, place]);
  const select = useCallback(
    (kind: string, id: string) => {
      if (kind === "topic") setGroupFilter((f) => ({ ...f, topic: f.topic === id ? null : (id as Topic) }));
      else go(id === "me" ? "me" : `${kind}:${id}`);
    },
    [go],
  );
  const highlight = useCallback((group: string | null) => controls.current?.highlight(group), []);

  const view = data?.view;
  const me = data?.me;
  const onGroups = view?.focus === "groups";
  const mineKey = me?.groups.map((g) => g.id).join() ?? "";
  const mine = useMemo(() => new Set(mineKey.split(",").filter(Boolean)), [mineKey]);
  const catalog = useMemo(
    () => ({
      colors: {
        ...groupColors(me?.allGroups ?? [], mine),
        ...Object.fromEntries(TOPICS.map((t) => [`topic:${t}`, TOPIC_COLOR[t]])),
      } as Record<string, string>,
      names: {
        ...Object.fromEntries((me?.allGroups ?? []).map((g) => [g.id, g.name])),
        ...Object.fromEntries(TOPICS.map((t) => [`topic:${t}`, TOPIC_LABEL[t]])),
      } as Record<string, string>,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me?.allGroups.length, mine],
  );
  const shown = useMemo(
    () => (view ? (onGroups ? filterGroups(view, groupFilter) : filterPeople(view, knownOnly, hidden)) : null),
    [view, onGroups, groupFilter, knownOnly, hidden],
  );
  const homes = useMemo(() => (view ? chooseHomes(view) : new Map<string, string>()), [view]);
  const scene = useMemo<Scene | null>(
    () => (shown ? { view: shown, homes, ...catalog, arrange: groupFilter.arrange, mine } : null),
    [shown, homes, catalog, groupFilter.arrange, mine],
  );

  if (!data || !me || !shown || !scene)
    return (
      <main className="boot">
        <p>{error ? "The prototype server did not answer. Check that it is running, then reload." : "Loading your web…"}</p>
      </main>
    );
  if (!me.onboarded)
    return (
      <GroupColors value={catalog.colors}>
        <Onboarding me={me} act={act} />
      </GroupColors>
    );

  const isPage = PAGES.includes(place);
  const section = isPage ? place : place.startsWith("group") ? "groups" : "me";
  const panel = data.view.panel;
  const isMe = panel.kind === "me";
  const hasStrangers = (isMe || panel.kind === "group") && data.view.nodes.some((n) => n.rel === "other");
  const topicsShown = isMe || panel.kind === "person" ? TOPICS.filter((t) => data.view.bubbles.some((b) => b.topic === t)) : [];

  const back = here.from && (
    <button className="back" onClick={() => history.back()} aria-label={`Back to ${here.from}`}>
      <span aria-hidden>&larr;</span>Back<span className="to">to {here.from}</span>
    </button>
  );

  return (
    <GroupColors value={catalog.colors}>
      <div className="shell">
        <nav className="side" aria-label="Main">
          <p className="brand">Yubble</p>
          <ul>
            {NAV.map((n) => (
              <li key={n.id}>
                <button aria-current={section === n.id ? "page" : undefined} onClick={() => go(n.id)}>
                  <NavIcon id={n.id} />
                  {n.label}
                </button>
              </li>
            ))}
          </ul>
          <p className="fiction">Prototype. Every student shown is fictional.</p>
        </nav>

        <div className="body">
          <header className="top">
            {back}
            <Search go={go} />
            <PeopleMenu me={me} go={go} act={act} />
            {error && <p role="alert" className="alert">That didn’t go through. Try again.</p>}
          </header>

          {place === "privacy" && <PrivacyPage me={me} act={act} />}
          {place === "data" && <DataPage act={act} go={go} />}

          {!isPage && (
            <main className={isMe ? "stage solo" : "stage"}>
              <section className={full ? "web full" : "web"} aria-label="Web">
                {full && (
                  <div className="fullbar">
                    {back}
                    <h2>{titleOf(place, data.view)}</h2>
                  </div>
                )}
                {onGroups ? (
                  <GroupTools view={data.view} filter={groupFilter} set={setGroupFilter} />
                ) : (
                  (hasStrangers || topicsShown.length > 0) && (
                    <div className="filters" role="group" aria-label="Show or hide">
                      {hasStrangers && (
                        <label>
                          <input type="checkbox" checked={knownOnly} onChange={(e) => setKnownOnly(e.target.checked)} />
                          Only people I know
                        </label>
                      )}
                      {topicsShown.map((t) => (
                        <label key={t}>
                          <input
                            type="checkbox"
                            checked={!hidden.has(t)}
                            style={{ accentColor: TOPIC_COLOR[t] }}
                            onChange={() => setHidden((h) => {
                              const next = new Set(h);
                              if (!next.delete(t)) next.add(t);
                              return next;
                            })}
                          />
                          {TOPIC_LABEL[t]}
                        </label>
                      ))}
                    </div>
                  )
                )}
                {shown.nodes.length ? (
                  <>
                    <GraphCanvas scene={scene} camera={here.camera} onSelect={select} controls={controls}>
                      {isMe && (
                        <OrgCard
                          key="me"
                          title="Your groups"
                          groups={me.groups}
                          hidden={new Set(me.groups.filter((g) => g.visibility === "only-me").map((g) => g.id))}
                          go={go}
                          highlight={highlight}
                          footer={<button className="quiet" onClick={() => go("groups")}>Find more groups</button>}
                        />
                      )}
                      {panel.kind === "person" && (
                        <OrgCard key={panel.id} title={`${panel.name.split(" ")[0]}’s groups`} groups={panel.groups} go={go} highlight={highlight} />
                      )}
                      <div className="zoom" role="group" aria-label="Zoom">
                        <button onClick={() => controls.current?.zoomIn()} aria-label="Zoom in">+</button>
                        <button onClick={() => controls.current?.zoomOut()} aria-label="Zoom out">−</button>
                        <button onClick={() => controls.current?.reset()} className="fit">Fit</button>
                        <button onClick={toggleFull} aria-label={full ? "Exit full screen" : "Full screen"} title={full ? "Exit full screen (Esc)" : "Full screen"}>
                          <FullIcon on={full} />
                        </button>
                      </div>
                    </GraphCanvas>
                    <Key kind={panel.kind} arrange={groupFilter.arrange} waiting={shown.nodes.some((n) => n.rel === "waiting")} />
                  </>
                ) : (
                  <p className="nothing">{onGroups ? "No groups match. Clear a filter to see more." : "There’s nobody to show here."}</p>
                )}
                {isMe && (
                  // The picture can't be read aloud, so the same people are listed for screen readers and keyboards.
                  <ul className="aside" aria-label="People you know">
                    {me.connections.map((c) => <li key={c.id}><button onClick={() => go(`person:${c.id}`)}>{c.name}</button></li>)}
                  </ul>
                )}
              </section>
              {onGroups ? (
                <aside className="panel" aria-label="All groups">
                  <Directory view={shown} mine={mine} filter={groupFilter} set={setGroupFilter} go={go} />
                </aside>
              ) : (
                !isMe && <SidePanel key={place} view={data.view} go={go} act={act} />
              )}
            </main>
          )}
        </div>
      </div>
    </GroupColors>
  );
}

function Key({ kind, arrange, waiting }: { kind: string; arrange: string; waiting: boolean }) {
  if (kind === "path") return null;
  if (kind === "groups")
    return (
      <p className="key">
        <span><i className="dot number">3</i>How many people you know there</span>
        <span><i className="dot mine" />You’re in this</span>
        <span>Larger circle: more members</span>
        <span>{arrange === "ties" ? "Close together: more people in common" : "Point at a group to see what it’s connected with"}</span>
      </p>
    );
  return (
    <p className="key">
      {kind !== "person" && <span><i className="ln light" /><i className="ln strong" />Thicker line, larger dot: stronger tie</span>}
      {kind === "me" && <span><i className="ln dash" />A group you’re not in, but people you know are</span>}
      <span><i className="dot pip" />Also in a group of that color</span>
      {waiting && <span><i className="dot hollow" />Waiting for them to confirm</span>}
      {kind !== "person" && <span><i className="dot absent" />Someone you haven’t added</span>}
    </p>
  );
}
