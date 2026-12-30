# Yubble (prototype)

A clickable web of a fictional college class: who knows whom, and through which groups.
Every student is invented. No real student data belongs in this folder.

## Run it

```powershell
npm install
npm run dev
```

Then open http://localhost:3010.

- `npm test`: privacy rules
- `npm run typecheck`: types
- `npm run build`: production build

## Where things are

| Path | What it does |
|---|---|
| `src/lib/policy.ts` | **The visibility rules.** Every read of the graph goes through here. |
| `src/lib/views.ts` | Builds what the browser receives for each screen |
| `src/lib/actions.ts` | Everything a user can change |
| `src/lib/seed.ts` | The fictional students, groups and connections |
| `src/lib/session.ts` | Temporary in-memory storage, to be replaced by a database |
| `src/lib/layout.ts` | Where people sit, and who each bubble is drawn around |
| `src/lib/campus.ts` | The catalog of about 230 fictional groups, and how related they are |
| `src/lib/geometry.ts` | Traces the soft bubble outlines |
| `src/lib/colors.ts` | One color per topic, with shades for groups |
| `src/components/GraphCanvas.tsx` | Draws the web: bubbles, lines, glow and hover |
| `src/components/` | The interface |
| `tests/privacy.test.ts` | Checks that hidden data never reaches the browser |
| `tests/adding.test.ts` | Checks who and which groups appear on My web |
| `tests/layout-*.test.ts` | Check that no bubble encloses someone who is not in the group |
| `tests/overview.test.ts` | Checks the Groups page |

## Rules the code enforces

1. A connection exists only when both people confirm it.
2. How well you know someone is visible only to you.
3. A link between two other people shows only if you are connected to both and both allow it.
4. A path shows only if everyone on it opted in. "No visible path" never says why.
5. Someone who opted out, blocked you, or is unlisted looks the same as someone who doesn't exist.
6. Sensitive groups are never imported and start private.
7. Someone you added shows as waiting, never as a connection, until they confirm.
8. Sharing a group draws at most a faint line. It is never called a connection.

## Which bubbles appear on My web

- Every group you're in, with everyone visible in it.
- Any other group with at least two people you know, showing only those people (dashed outline).
- Everything else is a small dot on the person. So is a bubble that can't reach someone without going around a non-member.

## How groups are compared

`src/lib/campus.ts` counts how many people two groups share and divides by what chance would give, so a big group isn't "related" to everything. "3x" means three times more people in common than chance. Pairs sharing fewer than 5 people are dropped, sizes are rounded to 5, and sensitive groups are left out. Only totals are kept.

## How tie strength works

`tieTo` in `src/lib/views.ts` adds these up, to a maximum of 9. Change the numbers there.

| Reason | Points |
|---|---|
| You live together | 4 |
| Same team, each | 3 |
| Close friend / friend / acquaintance | 3 / 1.5 / 0.5 |
| Same group of up to 10 / up to 25 / more | 1.5 / 1 / 0.4 |
| Each mutual connection, up to 8 | 0.3 |
| Same college | 0 |

It uses only your own answers and what you can already see, and only you see the result.

## Not built yet

Login, a database, real imports, reporting, data export, and expiring old memberships.
Fictional students answer connection requests automatically (about three in four say yes).
