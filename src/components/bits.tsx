import { createContext, useContext } from "react";
import { NEUTRAL } from "@/lib/colors";
import type { Action, GroupType, Level, Tie } from "@/lib/types";

/** Group id to color, shared by the web and every list. */
export const GroupColors = createContext<Record<string, string>>({});

export const BAND_LABEL: Record<Tie["band"], string> = { strong: "Strong tie", medium: "Medium tie", light: "Light tie" };

export const TYPE_LABEL: Record<GroupType, string> = { college: "Counselor group", team: "Team", club: "Club", major: "Major" };

export const LEVELS: { id: Level; label: string }[] = [
  { id: "close", label: "Close friend" },
  { id: "friend", label: "Friend" },
  { id: "acquaintance", label: "Acquaintance" },
];

export function Mark({ id }: { id: string }) {
  const colors = useContext(GroupColors);
  return <i className="sq" style={{ background: colors[id] ?? NEUTRAL }} aria-hidden />;
}

export type Act = (action: Action) => Promise<void>;
export type Go = (focus: string) => void;

/** How well you know someone. Only you ever see the answer. */
export function LevelPicker({ person, name, value, act }: { person: string; name: string; value?: Level; act: Act }) {
  return (
    <div className="levels" role="group" aria-label={`How you know ${name}`}>
      {LEVELS.map((l) => (
        <button key={l.id} aria-pressed={value === l.id} onClick={() => act({ type: "claim", person, level: l.id })}>
          {l.label}
        </button>
      ))}
    </div>
  );
}
