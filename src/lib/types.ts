export type Level = "close" | "friend" | "acquaintance";
export type GroupType = "college" | "team" | "club" | "major";
export type Topic = "athletics" | "arts" | "stem" | "politics" | "service" | "culture" | "careers" | "saybrook";
export type Source = "self" | "roster";
export type Visibility = "everyone" | "only-me";

export interface Settings {
  /** Who may see this person's confirmed connections. */
  connections: "mutual" | "only-me";
  /** Whether this person may appear as a step in someone else's path. */
  paths: boolean;
  /** Whether people they are not connected to can find them. */
  listed: boolean;
}

export interface Person {
  id: string;
  name: string;
  year: string;
  college: string;
  joined: boolean;
  settings: Settings;
}

export interface Group {
  id: string;
  name: string;
  type: GroupType;
  topic: Topic;
  blurb: string;
  /** Membership is never imported and starts private. */
  sensitive: boolean;
}

export interface Affiliation {
  person: string;
  group: string;
  source: Source;
  visibility: Visibility;
}

/** How strong the viewer's tie to someone is, and why. Computed only from what the viewer can see. */
export interface Tie {
  /** 0 to 1 */
  score: number;
  band: "strong" | "medium" | "light";
  reasons: string[];
}

/** A group drawn as an outline around the people in it. */
export interface Bubble {
  id: string;
  name: string;
  type: GroupType;
  topic: Topic;
  members: string[];
  /** Whose group this is: the person the view is about, or only their connections. */
  own: boolean;
}

/* ---- What the browser receives. Nothing here may carry hidden data. ---- */

export interface ViewNode {
  id: string;
  kind: "person" | "group";
  label: string;
  /** "waiting": the viewer added them, and they have not confirmed yet. */
  rel?: "me" | "known" | "waiting" | "other";
  /** Every group of theirs the viewer may see. Sent for people the viewer knows. */
  groups?: string[];
  joined?: boolean;
  topic?: Topic;
  /** Only on the viewer's own connections. */
  tie?: Tie;
  /** On groups: rough campus-wide size, and how many members the viewer knows. */
  size?: number;
  knows?: number;
}

export interface ViewEdge {
  a: string;
  b: string;
  /** "shared": in a group together, which is not a claim that they know each other. */
  kind: "social" | "waiting" | "shared" | "related";
  /** Only ever set on the viewer's own connections. */
  level?: Level;
  /** On related groups: how many times more members they share than chance would give. */
  lift?: number;
}

export interface PersonRef {
  id: string;
  name: string;
}
export interface GroupRef {
  id: string;
  name: string;
  type: GroupType;
  topic: Topic;
}

export type Panel =
  | { kind: "me" }
  | { kind: "groups" }
  | {
      kind: "person";
      id: string;
      name: string;
      year: string;
      college: string;
      joined: boolean;
      groups: (GroupRef & { source: Source })[];
      mutuals: PersonRef[];
      relation: "connected" | "waiting" | "asked-you" | "none";
      level?: Level;
      tie?: Tie;
      roommate: boolean;
    }
  | {
      kind: "group";
      id: string;
      name: string;
      type: GroupType;
      topic: Topic;
      blurb: string;
      sensitive: boolean;
      member: boolean;
      known: PersonRef[];
      through: (PersonRef & { via: PersonRef })[];
      others: (PersonRef & { joined: boolean })[];
      size: number;
      related: (GroupRef & { lift: number })[];
    }
  | { kind: "path"; target: PersonRef; steps: PersonRef[] | null; needsOptIn: boolean }
  | { kind: "missing" };

export interface View {
  focus: string;
  nodes: ViewNode[];
  edges: ViewEdge[];
  bubbles: Bubble[];
  panel: Panel;
}

export interface Me {
  onboarded: boolean;
  settings: Settings;
  groups: (GroupRef & { source: Source; visibility: Visibility })[];
  connections: (PersonRef & { level: Level })[];
  requests: PersonRef[];
  waiting: (PersonRef & { level: Level })[];
  blocked: PersonRef[];
  suggestions: (PersonRef & { shared: string[] })[];
  allGroups: (GroupRef & { blurb: string; sensitive: boolean; size: number })[];
}

export type Action =
  | { type: "claim"; person: string; level: Level }
  | { type: "roommate"; person: string; value: boolean }
  | { type: "remove"; person: string }
  | { type: "dismiss"; person: string }
  | { type: "join"; group: string; visibility?: Visibility }
  | { type: "leave"; group: string }
  | { type: "settings"; settings: Partial<Settings> }
  | { type: "block"; person: string }
  | { type: "unblock"; person: string }
  | { type: "opt-out"; person: string }
  | { type: "finish-onboarding" }
  | { type: "sample" }
  | { type: "reset" };

export interface ApiResponse {
  view: View;
  me: Me;
}
