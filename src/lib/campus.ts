import type { Group, GroupType, Topic } from "./types";

/**
 * A fictional campus: about 230 groups, and how closely they are related.
 *
 * Relatedness comes from an anonymous made-up population that exists only while
 * the totals are being added up. No individual from it is ever stored or sent.
 * The real version should work the same way: count, round, and discard.
 */

export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Entry extends Group {
  /** Groups the fictional class is concentrated in. */
  core: boolean;
}

const CORE: [string, string, GroupType, Topic, string, boolean?][] = [
  ["g-fc1", "Counselor Group 1", "college", "saybrook", "First-years who share a first-year counselor."],
  ["g-fc2", "Counselor Group 2", "college", "saybrook", "First-years who share a first-year counselor."],
  ["g-fc3", "Counselor Group 3", "college", "saybrook", "First-years who share a first-year counselor."],
  ["g-fc4", "Counselor Group 4", "college", "saybrook", "First-years who share a first-year counselor."],
  ["g-fc5", "Counselor Group 5", "college", "saybrook", "First-years who share a first-year counselor."],
  ["g-fc6", "Counselor Group 6", "college", "saybrook", "First-years who share a first-year counselor."],
  ["g-crew", "Lightweight Crew", "team", "athletics", "Rows out of the boathouse most mornings."],
  ["g-sail", "Sailing", "team", "athletics", "Practices on the harbor through late fall."],
  ["g-fence", "Fencing", "team", "athletics", "Foil, épée and sabre."],
  ["g-squash", "Squash", "team", "athletics", "Varsity squash."],
  ["g-track", "Track & Field", "team", "athletics", "Indoor and outdoor seasons."],
  ["g-soccer", "Club Soccer", "team", "athletics", "Plays other schools on weekends."],
  ["g-quantum", "Quantum Computing Club", "club", "stem", "Weekly problem sessions and guest talks."],
  ["g-orch", "Chamber Orchestra", "club", "arts", "Two concerts a term."],
  ["g-debate", "Debate Society", "club", "politics", "Weekly floor debates, open to all."],
  ["g-robot", "Robotics Club", "club", "stem", "Builds one competition robot a year."],
  ["g-outdoor", "Outdoors Club", "club", "athletics", "Hikes, climbing and a gear library."],
  ["g-improv", "Improv Troupe", "club", "arts", "Short-form shows every other Friday."],
  ["g-paper", "Student Newspaper", "club", "arts", "Reporting, design and photography."],
  ["g-film", "Film Society", "club", "arts", "Screenings with discussion after."],
  ["g-astro", "Astronomy Club", "club", "stem", "Observing nights at the campus telescope."],
  ["g-kitchen", "Community Kitchen", "club", "service", "Cooks and serves a weekly meal."],
  ["g-startup", "Startup Collective", "club", "careers", "Students building small companies."],
  ["g-faith", "Interfaith Fellowship", "club", "culture", "Weekly dinner and conversation across traditions.", true],
  ["g-forum", "Political Forum", "club", "politics", "Student-led political discussion.", true],
];

const MORE: Record<Exclude<Topic, "saybrook">, string> = {
  athletics:
    "Heavyweight Crew, Women's Crew, Swimming & Diving, Volleyball, Field Hockey, Lacrosse, Tennis, Golf, Cross Country, Gymnastics, Ice Hockey, Basketball, Softball, Club Rugby, Ultimate, Water Polo, Club Tennis, Table Tennis, Badminton, Climbing Team, Cycling Team, Triathlon, Ski Team, Equestrian, Judo, Taekwondo, Boxing Club, Powerlifting, Running Club, Figure Skating",
  arts:
    "Baroque Ensemble, Symphony Orchestra, Jazz Collective, Wind Ensemble, Glee Club, The Night Owls A Cappella, The Low Notes A Cappella, The Treble Makers A Cappella, Tap Company, Ballet Company, Hip-Hop Crew, Ballroom Dance, Contemporary Dance, Musical Theater, Shakespeare Company, Sketch Comedy, Stand-Up Club, Playwrights' Lab, Poetry Slam, Literary Magazine, Humor Magazine, Photography Society, Ceramics Studio, Printmaking Club, Life Drawing, Fashion Collective, Campus Radio, Podcast Network, Documentary Makers, Design Studio, Songwriters' Circle, Architecture Society",
  stem:
    "Physics Society, Math Society, Chemistry Club, Biology Society, Neuroscience Club, Data Science Club, Computer Society, Women in Computing, Cybersecurity Club, Game Developers, Machine Learning Reading Group, Aerospace Team, Formula Racing Team, Solar Car, Bridge Builders, Makers' Guild, Biomedical Engineers, Synthetic Biology Team, Climate Science Group, Geology Club, Statistics Club, Hackathon Organizers, Electronics Club, Amateur Radio, Science Magazine, Pre-Med Society, Public Health Club, Rocketry",
  politics:
    "Model UN, Mock Trial, Moot Court, Parliamentary Debate, Policy Review, Foreign Affairs Journal, Climate Action, Voter Registration Drive, Civil Liberties Union, Housing Policy Group, Education Reform, Economic Policy Forum, Student Government, Urban Affairs, Labor Studies Circle, Constitution Society, Human Rights Watchers, Free Speech Forum, Energy Policy Club, Security Studies, Journal of Law, Diplomacy Simulation",
  service:
    "Tutoring Partnership, Reading Mentors, Math Mentors, Hospital Volunteers, Food Rescue, Habitat Builders, Shelter Overnight, Refugee Welcome, Animal Shelter Friends, Community Garden, Tax Help Clinic, Blood Drive, Big Siblings, Senior Visitors, Coding for Kids, Science Fair Mentors, Music for Schools, Adaptive Sports Buddies, River Cleanup, Bike Repair Collective, Crisis Line, First Aid Corps, Books to Prisons, Health Clinic Navigators",
  culture:
    "Korean Culture Club, Chinese Dance Society, South Asian Society, Caribbean Students, African Students, Latin American Alliance, Brazilian Club, Mexican Folk Dance, Filipino Club, Vietnamese Students, Japanese Tea Society, Persian Culture Club, Hellenic Society, Italian Table, French Table, German Table, Irish Society, Nordic Club, Turkish Students, Eastern European Society, Hawaiian Club, Southern Society, International Students, Lunar New Year Committee",
  careers:
    "Consulting Group, Investment Club, Women in Business, Venture Fellows, Real Estate Club, Marketing Society, Product Managers, Social Enterprise Club, Finance Society, Pre-Law Society, Journalism Careers, Entrepreneurs' Table, Trading Club, Nonprofit Consulting, Tech Transfer Club, Sports Business Club, Public Speaking Club, Case Competition Team, Alumni Mentors, Private Equity Readers",
};

const MAJORS: [string, Topic][] = [
  ["Economics", "careers"], ["Computer Science", "stem"], ["Political Science", "politics"], ["Biology", "stem"],
  ["History", "politics"], ["Physics", "stem"], ["Psychology", "stem"], ["English", "arts"],
  ["Mathematics", "stem"], ["Electrical Engineering", "stem"], ["Mechanical Engineering", "stem"], ["Chemistry", "stem"],
  ["Global Affairs", "politics"], ["Art", "arts"], ["Music", "arts"], ["Film Studies", "arts"], ["Environmental Studies", "service"],
  ["Public Health", "service"], ["Sociology", "service"], ["Philosophy", "politics"], ["Anthropology", "culture"], ["East Asian Studies", "culture"],
];

const BLURB: Record<Topic, string> = {
  athletics: "Trains and competes together.",
  arts: "Makes, performs or publishes original work.",
  stem: "Projects, talks and problem-solving.",
  politics: "Argues about policy, law and public life.",
  service: "Volunteers in the city.",
  culture: "Celebrates and shares a culture or language.",
  careers: "Explores work after college.",
  saybrook: "Part of the college.",
};

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const CATALOG: Entry[] = [
  ...CORE.map(([id, name, type, topic, blurb, sensitive]): Entry => ({ id, name, type, topic, blurb, sensitive: !!sensitive, core: true })),
  ...MAJORS.map(([name, topic]): Entry => ({
    id: `m-${slug(name)}`,
    name: `${name} major`,
    type: "major",
    topic,
    blurb: `Students majoring, or planning to major, in ${name}.`,
    sensitive: false,
    core: false,
  })),
  ...(Object.entries(MORE) as [Topic, string][]).flatMap(([topic, names]) =>
    names.split(", ").map((name, i): Entry => ({
      id: `c-${slug(name)}`,
      name,
      type: topic === "athletics" && i < 13 ? "team" : "club",
      topic,
      blurb: BLURB[topic],
      sensitive: false,
      core: false,
    })),
  ),
];

/** Groups that attract the same people, so that the map has real structure to find. */
const BUNDLES = [
  "g-crew m-economics c-investment-club c-finance-society",
  "c-heavyweight-crew m-economics c-sports-business-club",
  "g-quantum m-physics c-physics-society g-astro",
  "g-quantum m-computer-science c-computer-society c-machine-learning-reading-group",
  "g-robot m-mechanical-engineering c-formula-racing-team c-makers-guild",
  "m-electrical-engineering c-electronics-club c-amateur-radio c-solar-car",
  "m-mathematics c-math-society c-statistics-club c-trading-club",
  "m-biology c-pre-med-society c-hospital-volunteers c-biology-society",
  "m-public-health c-public-health-club c-health-clinic-navigators g-kitchen",
  "m-political-science g-debate c-model-un c-policy-review",
  "m-global-affairs c-foreign-affairs-journal c-diplomacy-simulation c-french-table",
  "m-history c-pre-law-society c-mock-trial c-constitution-society",
  "m-english c-literary-magazine c-poetry-slam g-paper",
  "g-paper c-podcast-network c-documentary-makers c-journalism-careers",
  "m-music g-orch c-symphony-orchestra c-music-for-schools",
  "g-orch c-baroque-ensemble m-mathematics",
  "g-improv c-sketch-comedy c-humor-magazine c-stand-up-club",
  "m-film-studies g-film c-documentary-makers c-photography-society",
  "m-art c-ceramics-studio c-printmaking-club c-life-drawing c-design-studio",
  "g-startup c-venture-fellows m-computer-science c-product-managers",
  "m-economics c-consulting-group c-women-in-business c-case-competition-team",
  "m-environmental-studies c-climate-action c-river-cleanup c-community-garden g-outdoor",
  "g-outdoor c-climbing-team c-ski-team c-geology-club",
  "g-track c-cross-country c-running-club c-triathlon",
  "g-squash c-tennis c-investment-club c-golf",
  "g-sail c-swimming-diving c-water-polo c-river-cleanup",
  "m-east-asian-studies c-korean-culture-club c-chinese-dance-society c-lunar-new-year-committee c-japanese-tea-society",
  "c-south-asian-society c-hip-hop-crew c-international-students",
  "c-latin-american-alliance c-mexican-folk-dance c-refugee-welcome",
  "m-sociology c-housing-policy-group c-shelter-overnight c-books-to-prisons",
  "c-tutoring-partnership c-reading-mentors c-education-reform m-psychology",
  "c-coding-for-kids c-women-in-computing c-hackathon-organizers m-computer-science",
].map((b) => b.split(" "));

/** Totals built from fewer people than this are not shown. */
export const MIN_SHARED = 5;
const POPULATION = 1500;

export interface Relation {
  a: string;
  b: string;
  /** How many times more members the two share than if people joined at random. */
  lift: number;
}

function tally() {
  const rnd = random(1701);
  const open = CATALOG.filter((g) => g.type !== "college");
  const byTopic = new Map<Topic, Entry[]>();
  for (const g of open) byTopic.set(g.topic, [...(byTopic.get(g.topic) ?? []), g]);
  const topics = [...byTopic.keys()];
  const majors = open.filter((g) => g.type === "major");
  // A few groups in each topic are much more popular than the rest.
  const pick = (list: Entry[]) => list[Math.floor(rnd() ** 1.7 * list.length)];

  const size = new Map<string, number>();
  const pair = new Map<string, number>();
  for (let i = 0; i < POPULATION; i++) {
    const mine = new Set<string>();
    const bundle = rnd() < 0.6 ? BUNDLES[Math.floor(rnd() * BUNDLES.length)] : [];
    for (const id of bundle) if (rnd() < 0.62) mine.add(id);
    if (![...mine].some((id) => id.startsWith("m-"))) mine.add(pick(majors).id);
    const topic = topics[Math.floor(rnd() * topics.length)];
    for (let k = rnd() * 3; k > 0; k--) {
      const g = pick(byTopic.get(rnd() < 0.72 ? topic : topics[Math.floor(rnd() * topics.length)])!);
      if (g.type !== "major") mine.add(g.id);
    }
    const ids = [...mine].sort();
    ids.forEach((a, x) => {
      size.set(a, (size.get(a) ?? 0) + 1);
      for (const b of ids.slice(x + 1)) pair.set(`${a} ${b}`, (pair.get(`${a} ${b}`) ?? 0) + 1);
    });
  }

  const sensitive = new Set(CATALOG.filter((g) => g.sensitive).map((g) => g.id));
  const relations: Relation[] = [];
  for (const [key, shared] of pair) {
    const [a, b] = key.split(" ");
    if (shared < MIN_SHARED || sensitive.has(a) || sensitive.has(b)) continue;
    const expected = (size.get(a)! * size.get(b)!) / POPULATION;
    // Pulled slightly towards 1 so that tiny groups don't produce wild ratios.
    const lift = (shared + 2) / (expected + 2);
    if (lift >= 1.5) relations.push({ a, b, lift: Math.round(lift * 10) / 10 });
  }
  relations.sort((x, y) => y.lift - x.lift);

  return {
    // Rounded, so that a total can't be used to work out who joined or left.
    sizes: new Map(CATALOG.map((g) => [g.id, g.type === "college" ? 20 : Math.max(10, Math.round((size.get(g.id) ?? 0) / 5) * 5)])),
    relations,
  };
}

export const CAMPUS = tally();
