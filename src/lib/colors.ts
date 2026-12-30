import type { GroupRef, Topic } from "./types";

/** A group's color says what kind of group it is, on every screen. Checked for contrast and color blindness. */
export const TOPIC_COLOR: Record<Topic, string> = {
  stem: "#2468e0",
  athletics: "#ea7317",
  service: "#0f9073",
  politics: "#9250dd",
  arts: "#d63b74",
  careers: "#0c93ae",
  culture: "#b08400",
  saybrook: "#5b6b86",
};
export const TOPIC_LABEL: Record<Topic, string> = {
  athletics: "Athletics",
  arts: "Arts & media",
  stem: "STEM",
  politics: "Politics & policy",
  service: "Service",
  culture: "Culture & faith",
  careers: "Careers",
  saybrook: "Saybrook",
};
export const TOPICS = Object.keys(TOPIC_LABEL) as Topic[];

export const NAVY = "#0b2a55";
/** People who share no group with whoever is on screen. */
export const NEUTRAL = "#536ba0";

const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** `t` of the way from one hex color to another. */
export function mix(from: string, to: string, t: number): string {
  const [a, b] = [parse(from), parse(to)];
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

export function alpha(hex: string, a: number): string {
  return `rgba(${parse(hex).join(",")},${a})`;
}

/** Groups of one topic take turns with three shades of its color. The viewer's own go first, so those differ. */
export function groupColors(all: GroupRef[], mine: Set<string>): Record<string, string> {
  const groups = [...all.filter((g) => mine.has(g.id)), ...all.filter((g) => !mine.has(g.id))];
  const seen: Partial<Record<Topic, number>> = {};
  return Object.fromEntries(
    groups.map((g) => {
      const i = (seen[g.topic] = (seen[g.topic] ?? -1) + 1);
      const base = TOPIC_COLOR[g.topic];
      return [g.id, i % 3 === 1 ? mix(base, "#0b1830", 0.32) : i % 3 === 2 ? mix(base, "#ffffff", 0.25) : base];
    }),
  );
}
