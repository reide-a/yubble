"use client";

import { useState } from "react";
import type { Panel, PersonRef, View } from "@/lib/types";
import { BAND_LABEL, LevelPicker, Mark, TYPE_LABEL, type Act, type Go } from "./bits";

interface Props {
  view: View;
  go: Go;
  act: Act;
}

const People = ({ people, go }: { people: PersonRef[]; go: Go }) => (
  <ul className="rows">
    {people.map((p) => (
      <li key={p.id}><button className="row" onClick={() => go(`person:${p.id}`)}>{p.name}</button></li>
    ))}
  </ul>
);

export default function SidePanel({ view, go, act }: Props) {
  const p = view.panel;
  return (
    <aside className="panel" aria-label="Details">
      {p.kind === "person" && <PersonPanel p={p} go={go} act={act} />}
      {p.kind === "group" && <GroupPanel p={p} go={go} act={act} />}
      {p.kind === "path" && <PathPanel p={p} go={go} act={act} />}
      {p.kind === "missing" && (
        <>
          <h1>Not listed</h1>
          <p>This person isn’t on the web. They may not have joined, or they may have chosen not to appear.</p>
          <button onClick={() => go("me")}>Back to my web</button>
        </>
      )}
    </aside>
  );
}

function GroupPanel({ p, go, act }: { p: Extract<Panel, { kind: "group" }>; go: Go; act: Act }) {
  const [all, setAll] = useState(false);
  const others = all ? p.others : p.others.slice(0, 8);
  return (
    <>
      <p className="crumb"><Mark id={p.id} />{TYPE_LABEL[p.type]}, about {p.size} members</p>
      <h1>{p.name}</h1>
      <p>{p.blurb}</p>
      {p.sensitive && <p className="note">Membership here is private unless a member chooses to show it, and it is never imported.</p>}

      <section>
        <h2>You know</h2>
        {p.known.length ? <People people={p.known} go={go} /> : <p className="empty">Nobody here yet.</p>}
      </section>

      {p.through.length > 0 && (
        <section>
          <h2>Someone could introduce you to</h2>
          <ul className="rows">
            {p.through.map((t) => (
              <li key={t.id}>
                <button className="row" onClick={() => go(`path:${t.id}`)}>{t.name}<small>through {t.via.name}</small></button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {p.others.length > 0 && (
        <section>
          <h2>{p.known.length || p.through.length ? "Everyone else" : "Members"}</h2>
          <ul className="rows">
            {others.map((o) => (
              <li key={o.id}>
                <button className="row" onClick={() => go(`person:${o.id}`)}>{o.name}{!o.joined && <small>Not joined yet</small>}</button>
              </li>
            ))}
          </ul>
          {p.others.length > others.length && <button className="quiet" onClick={() => setAll(true)}>Show all {p.others.length}</button>}
        </section>
      )}

      {p.related.length > 0 && (
        <section>
          <h2>Most connected with</h2>
          <ul className="rows">
            {p.related.map((r) => (
              <li key={r.id}>
                <button className="row lift" onClick={() => go(`group:${r.id}`)}>
                  <Mark id={r.id} />{r.name}<small>{r.lift}×</small>
                  <span className="track" aria-hidden><i style={{ width: `${Math.min(r.lift / 8, 1) * 100}%` }} /></span>
                </button>
              </li>
            ))}
          </ul>
          <p className="hint">How many times more people they share than chance would give. Counted across campus, never by name.</p>
        </section>
      )}

      {p.member ? (
        <button className="quiet" onClick={() => act({ type: "leave", group: p.id })}>Remove me from this group</button>
      ) : (
        <button className="primary" onClick={() => act({ type: "join", group: p.id })}>I’m in this group</button>
      )}
    </>
  );
}

function PersonPanel({ p, go, act }: { p: Extract<Panel, { kind: "person" }>; go: Go; act: Act }) {
  const [blocking, setBlocking] = useState(false);
  const first = p.name.split(" ")[0];
  return (
    <>
      <p className="crumb">{p.college} ’{p.year.slice(2)}</p>
      <h1>{p.name}</h1>

      {p.relation === "connected" && <p>You’re connected.</p>}
      {p.relation === "waiting" && (
        <p>{p.joined ? `Waiting for ${first} to confirm.` : `${first} hasn’t joined. If they do, they’ll be asked whether they know you.`}</p>
      )}
      {p.relation === "asked-you" && <p>{first} says they know you. Do you know them?</p>}
      {p.relation === "none" && !p.joined && (
        <p className="note">{first} hasn’t joined. Only public roster information is shown.</p>
      )}

      {p.tie && (
        <section className="tie">
          <h2>{BAND_LABEL[p.tie.band]}</h2>
          <div className="meter" aria-hidden><i style={{ width: `${Math.max(p.tie.score * 100, 6)}%` }} /></div>
          <ul>{p.tie.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        </section>
      )}

      <section>
        <h2>{p.level ? "How you know them" : `Do you know ${first}?`}</h2>
        <LevelPicker person={p.id} name={p.name} value={p.level} act={act} />
        {p.level && (
          <label className="check">
            <input
              type="checkbox"
              checked={p.roommate}
              onChange={(e) => act({ type: "roommate", person: p.id, value: e.target.checked })}
            />
            We live together
          </label>
        )}
        <p className="hint">Only you see these answers.</p>
        {p.level && <button className="quiet" onClick={() => act({ type: "remove", person: p.id })}>Remove this connection</button>}
      </section>

      {p.relation !== "connected" && p.joined && (
        <button className="primary" onClick={() => go(`path:${p.id}`)}>How am I connected to {first}?</button>
      )}

      {p.mutuals.length > 0 && (
        <section>
          <h2>You both know</h2>
          <People people={p.mutuals} go={go} />
        </section>
      )}

      {blocking ? (
        <div className="confirm">
          <p>{first} won’t see you and you won’t see them. They aren’t told.</p>
          <button className="danger" onClick={() => act({ type: "block", person: p.id })}>Block {first}</button>
          <button className="quiet" onClick={() => setBlocking(false)}>Cancel</button>
        </div>
      ) : (
        <button className="quiet" onClick={() => setBlocking(true)}>Block…</button>
      )}
    </>
  );
}

function PathPanel({ p, go, act }: { p: Extract<Panel, { kind: "path" }>; go: Go; act: Act }) {
  return (
    <>
      <p className="crumb">How you’re connected</p>
      <h1>{p.target.name}</h1>
      {p.steps ? (
        <>
          <ol className="steps">
            {p.steps.map((s) => (
              <li key={s.id}><button className="row" onClick={() => go(s.id === "me" ? "me" : `person:${s.id}`)}>{s.name}</button></li>
            ))}
          </ol>
          <p className="hint">Everyone on this path agreed to appear in paths.</p>
        </>
      ) : p.needsOptIn ? (
        <>
          <p>Paths work both ways: to look for one, you also agree to be a step in other people’s.</p>
          <button className="primary" onClick={() => act({ type: "settings", settings: { connections: "mutual", paths: true } })}>
            Turn on paths
          </button>
          <p className="hint">Your connections become visible to people you share a connection with. You can turn this off under Privacy.</p>
        </>
      ) : (
        <p>No visible path to {p.target.name.split(" ")[0]} right now.</p>
      )}
      <button className="quiet" onClick={() => go(`person:${p.target.id}`)}>About {p.target.name.split(" ")[0]}</button>
    </>
  );
}
