/**
 * Seed content for the public demo — and for anyone who wants to see Recall
 * working before writing a note. The bodies mirror the notes the retrieval eval
 * runs against (`evals/cases.json`), so the demo shows exactly what
 * `npm run eval` measures; `demoNotes.test.js` keeps the two in step.
 *
 * The ids are stable, so loading the demo twice adds nothing and a seeded note
 * can be edited or deleted like any other note.
 */

const DAY = 24 * 60 * 60 * 1000;

const drafts = [
  {
    id: "deploy-setup",
    daysAgo: 16,
    title: "Deployment setup",
    content:
      "We deploy the client to Vercel and the API to Railway. Environment variables live in each platform's dashboard, and the database is MongoDB Atlas. Rotate secrets before every redeploy.",
  },
  {
    id: "sourdough",
    daysAgo: 12,
    title: "Sourdough starter",
    content:
      "Feed the starter twice a day with equal parts flour and water by weight. It is ready when it doubles within four hours. Keep it at room temperature and discard half before feeding.",
  },
  {
    id: "interview",
    daysAgo: 8,
    title: "Interview notes",
    content:
      "Morrow interview: they care about retrieval quality and citations. Prepare a short demo of ask-your-notes with visible sources. Review the eval harness idea before the call.",
  },
  {
    id: "lisbon",
    daysAgo: 5,
    title: "Lisbon trip",
    content:
      "Fly in May when prices drop. Stay near Alfama. Book the tram tour early and leave one afternoon free for Belem.",
  },
  {
    id: "eval-ideas",
    daysAgo: 3,
    title: "Eval harness idea",
    content:
      "prompt-lab: keep a registry of prompt versions, run each against a fixed dataset, score with exact match, a rubric, or an LLM judge, then chart the results to catch regressions between versions.",
  },
  {
    id: "opencode",
    daysAgo: 1,
    title: "OpenCode notes",
    content:
      "OpenCode themes are JSON files in the config directory. Keybinds are overridden in the same config, and skills live in .opencode/skills. The desktop app shares the server with the CLI.",
  },
];

/** A question the seeded notes actually answer. */
export const DEMO_QUESTION = "Where does the API run?";

/** The demo notes as note objects, dated backwards from `now`. */
export function buildDemoNotes(now = Date.now()) {
  return drafts.map(({ id, title, content, daysAgo }) => ({
    _id: `demo-${id}`,
    title,
    content,
    createdAt: new Date(now - daysAgo * DAY).toISOString(),
  }));
}

/** The demo notes that aren't in `existing` yet, so loading twice is safe. */
export function demoNotesMissing(existing = []) {
  const have = new Set(existing.map((note) => note._id));
  return buildDemoNotes().filter((note) => !have.has(note._id));
}
