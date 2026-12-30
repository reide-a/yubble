"use client";

import { useEffect, useRef, useState } from "react";
import { TOPICS, TOPIC_LABEL } from "@/lib/colors";
import type { Me } from "@/lib/types";
import { LevelPicker, Mark, type Act } from "./bits";
import { SettingsForm } from "./Pages";

export default function Onboarding({ me, act }: { me: Me; act: Act }) {
  const [step, setStep] = useState(0);
  // Answered people stay on screen, so the list doesn't shift under your cursor.
  const [deck, setDeck] = useState<Me["suggestions"]>([]);
  const [text, setText] = useState("");
  const [wide, setWide] = useState<Set<string>>(new Set());
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (step > 0) heading.current?.focus();
  }, [step]);

  const level = new Map([...me.connections, ...me.waiting].map((c) => [c.id, c.level]));
  const waiting = new Set(me.waiting.map((p) => p.id));
  const next = () => {
    if (step === 1) setDeck(me.suggestions);
    setStep(step + 1);
  };

  if (step === 0)
    return (
      <main className="intro">
        <p className="brand">Yubble</p>
        <h1>See how your class fits together.</h1>
        <p>A web of who you know at Saybrook, the groups you share, and who could introduce you to the rest.</p>
        <div className="inline">
          <button className="primary" onClick={next}>Make my web</button>
          <button onClick={() => act({ type: "sample" })}>Look around with a sample student</button>
        </div>
        <p className="hint">This is a prototype. All 120 students are fictional, and nothing you enter is kept after the server stops.</p>
      </main>
    );

  return (
    <main className="intro steps-page">
      <p className="crumb">Step {step} of 3</p>
      {step === 1 && (
        <>
          <h1 ref={heading} tabIndex={-1}>What are you part of?</h1>
          <p>You can change this later. Groups marked private are visible only to you unless you decide otherwise.</p>
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Find a group" aria-label="Find a group" />
          {[...TOPICS].reverse().map((t) => {
            const chosen = (id: string) => me.groups.some((m) => m.id === id);
            const all = me.allGroups
              .filter((g) => g.topic === t && g.name.toLowerCase().includes(text.trim().toLowerCase()))
              .sort((a, b) => b.size - a.size);
            // The biggest few, plus anything already picked; the rest on request.
            const list = text || wide.has(t) ? all : all.filter((g, i) => i < 7 || chosen(g.id));
            if (!list.length) return null;
            return (
            <fieldset key={t} className="picks">
              <legend>{TOPIC_LABEL[t]}</legend>
              {list.map((g) => {
                const on = me.groups.some((m) => m.id === g.id);
                return (
                  <button key={g.id} aria-pressed={on} onClick={() => act(on ? { type: "leave", group: g.id } : { type: "join", group: g.id })}>
                    <Mark id={g.id} />{g.name}{g.sensitive && <small>private</small>}
                  </button>
                );
              })}
              {all.length > list.length && (
                <button className="quiet" onClick={() => setWide(new Set([...wide, t]))}>{all.length - list.length} more</button>
              )}
            </fieldset>
            );
          })}
        </>
      )}
      {step === 2 && (
        <>
          <h1 ref={heading} tabIndex={-1}>Do you know any of these people?</h1>
          <p>Leave anyone you don’t know. A connection appears once you both confirm it, and only you see how well you know them.</p>
          {deck.length === 0 && <p className="note">You haven’t picked a group, so there’s nobody to suggest. You can search for people from your web.</p>}
          <ul className="deck">
            {deck.map((s) => (
              <li key={s.id}>
                <div>
                  <strong>{s.name}</strong>
                  <small>{waiting.has(s.id) ? "Waiting for an answer" : level.has(s.id) ? "Connected" : s.shared.join(", ")}</small>
                </div>
                <LevelPicker person={s.id} name={s.name} value={level.get(s.id)} act={act} />
              </li>
            ))}
          </ul>
        </>
      )}
      {step === 3 && (
        <>
          <h1 ref={heading} tabIndex={-1}>Who gets to see what?</h1>
          <SettingsForm settings={me.settings} act={act} />
        </>
      )}
      <div className="footer">
        <button className="quiet" onClick={() => setStep(step - 1)}>Back</button>
        {step < 3 ? (
          <button className="primary" onClick={next}>Continue</button>
        ) : (
          <button className="primary" onClick={() => act({ type: "finish-onboarding" })}>Open my web</button>
        )}
      </div>
    </main>
  );
}
