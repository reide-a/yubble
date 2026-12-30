"use client";

import { useState } from "react";
import type { Me, PersonRef, Settings } from "@/lib/types";
import { Mark, type Act, type Go } from "./bits";

export function SettingsForm({ settings, act }: { settings: Settings; act: Act }) {
  const set = (s: Partial<Settings>) => act({ type: "settings", settings: s });
  return (
    <div className="settings">
      <fieldset>
        <legend>Who can see your connections</legend>
        <label>
          <input type="radio" name="connections" checked={settings.connections === "mutual"} onChange={() => set({ connections: "mutual" })} />
          <span>Mutual connections<small>A link shows only to someone connected to both of you.</small></span>
        </label>
        <label>
          <input type="radio" name="connections" checked={settings.connections === "only-me"} onChange={() => set({ connections: "only-me" })} />
          <span>Only me<small>The other person still sees their own link to you.</small></span>
        </label>
      </fieldset>
      <fieldset>
        <legend>Finding and being found</legend>
        <label>
          <input type="checkbox" checked={settings.paths} disabled={settings.connections === "only-me"} onChange={(e) => set({ paths: e.target.checked })} />
          <span>
            Let me appear in paths
            <small>
              {settings.connections === "only-me"
                ? "Unavailable while only you can see your connections."
                : "You can be a step between two people who don’t know each other. You need this on to look for paths yourself."}
            </small>
          </span>
        </label>
        <label>
          <input type="checkbox" checked={settings.listed} onChange={(e) => set({ listed: e.target.checked })} />
          <span>List me in search and groups<small>If this is off, only your connections can find you.</small></span>
        </label>
      </fieldset>
    </div>
  );
}

export function PrivacyPage({ me, act }: { me: Me; act: Act }) {
  const [sure, setSure] = useState(false);
  return (
    <main className="page">
      <h1>Privacy</h1>
      <SettingsForm settings={me.settings} act={act} />

      {me.groups.length > 0 && (
        <fieldset className="groupvis">
          <legend>Who can see your groups</legend>
          {me.groups.map((g) => (
            <label key={g.id}>
              <span><Mark id={g.id} />{g.name}</span>
              <select
                value={g.visibility}
                onChange={(e) => act({ type: "join", group: g.id, visibility: e.target.value as "everyone" | "only-me" })}
              >
                <option value="everyone">Everyone here</option>
                <option value="only-me">Only me</option>
              </select>
            </label>
          ))}
        </fieldset>
      )}

      {me.blocked.length > 0 && (
        <section>
          <h2>Blocked</h2>
          {me.blocked.map((b) => (
            <p key={b.id} className="inline">{b.name}<button className="quiet" onClick={() => act({ type: "unblock", person: b.id })}>Unblock</button></p>
          ))}
        </section>
      )}

      <section>
        <h2>Delete everything</h2>
        <p>Removes your groups, connections and settings. In this prototype it also starts you over.</p>
        {sure ? (
          <div className="confirm">
            <button className="danger" onClick={() => act({ type: "reset" })}>Delete my data</button>
            <button className="quiet" onClick={() => setSure(false)}>Cancel</button>
          </div>
        ) : (
          <button className="quiet" onClick={() => setSure(true)}>Delete my data…</button>
        )}
      </section>
    </main>
  );
}

export function DataPage({ act, go }: { act: Act; go: Go }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<PersonRef[] | null>(null);
  const [chosen, setChosen] = useState<PersonRef | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const look = async (e: React.FormEvent) => {
    e.preventDefault();
    setDone(null);
    setChosen(null);
    const res = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    });
    setFound(res.ok ? (await res.json()).people : []);
  };

  return (
    <main className="page">
      <h1>Your data</h1>
      <div className="compare">
        <section>
          <h2>Listed before you join</h2>
          <ul>
            <li>Name, college and class year</li>
            <li>Varsity team, from the public roster</li>
          </ul>
        </section>
        <section>
          <h2>Only if you add it</h2>
          <ul>
            <li>Who you know, and how well</li>
            <li>Clubs and other groups</li>
          </ul>
        </section>
        <section>
          <h2>Never collected</h2>
          <ul>
            <li>Photos taken from other sites</li>
            <li>Home address, room or birthday</li>
            <li>Religious, political or identity groups you didn’t add yourself</li>
          </ul>
        </section>
      </div>

      <section className="optout">
        <h2>Take my name off</h2>
        <p>You don’t need an account. Your name leaves every web and search, and later imports can’t bring it back.</p>
        <form onSubmit={look}>
          <label htmlFor="who">Your name</label>
          <div className="inline">
            <input id="who" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Try “wick”" required />
            <button>Find my listing</button>
          </div>
        </form>
        {found && !found.length && <p role="status">No listing matches that name, so there’s nothing to remove.</p>}
        {found && found.length > 0 && !chosen && (
          <ul className="rows">
            {found.map((p) => (
              <li key={p.id}><button className="row" onClick={() => setChosen(p)}>{p.name}</button></li>
            ))}
          </ul>
        )}
        {chosen && (
          <div className="confirm">
            <p>Take {chosen.name} off the web?</p>
            <button
              className="danger"
              onClick={async () => {
                await act({ type: "opt-out", person: chosen.id });
                setDone(chosen.name);
                setChosen(null);
                setFound(null);
                setQuery("");
              }}
            >
              Take my name off
            </button>
            <button className="quiet" onClick={() => setChosen(null)}>Cancel</button>
          </div>
        )}
        {done && <p role="status" className="note">{done} is off the web. <button className="quiet" onClick={() => go("me")}>Back to my web</button></p>}
        <p className="hint">The real version would confirm it’s you with a link to your Yale email.</p>
      </section>
    </main>
  );
}
