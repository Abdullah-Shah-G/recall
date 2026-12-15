/**
 * Retrieval eval: the same chunking, embeddings and ranking the app uses, run in
 * Node against a fixed set of notes and questions.
 *
 * It answers one question honestly: when someone asks something the notes cover,
 * does the right note come back — and when nobody's notes cover it, does Recall
 * stay quiet instead of guessing?
 *
 *   npm run eval
 *
 * No API key and no network beyond the one-time model download, so it can run in
 * CI. Exits non-zero when a case misses.
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { pipeline, env } from "@huggingface/transformers";
import { chunkText } from "../src/ai/chunk.js";
import { EMBEDDING_MODEL, EMBEDDING_QUERY_PREFIX, RELEVANCE_FLOOR } from "../src/ai/config.js";
import { rankChunks } from "../src/ai/retrieval.js";

const here = dirname(fileURLToPath(import.meta.url));
const { notes, cases } = JSON.parse(await readFile(join(here, "cases.json"), "utf8"));

const TOP_K = 3;

env.allowLocalModels = false;

function embedder() {
  return pipeline("feature-extraction", EMBEDDING_MODEL, { dtype: "q8" });
}

function vectorOf(tensor, index) {
  return Float32Array.from(tensor[index].data);
}

const chunks = notes.flatMap((note) =>
  chunkText(note.content).map((text, index) => ({
    id: `${note.id}:${index}`,
    noteId: note.id,
    title: note.title,
    text,
  })),
);

const extractor = await embedder();
const noteVectors = await extractor(
  chunks.map((chunk) => `${chunk.title}\n${chunk.text}`),
  { pooling: "mean", normalize: true },
);

const indexed = chunks.map((chunk, index) => ({
  ...chunk,
  vector: vectorOf(noteVectors, index),
}));

const results = [];

for (const testCase of cases) {
  const queryVector = await extractor([`${EMBEDDING_QUERY_PREFIX}${testCase.question}`], {
    pooling: "mean",
    normalize: true,
  });

  const ranked = rankChunks(
    testCase.question,
    vectorOf(queryVector, 0),
    indexed,
    { limit: TOP_K, minSemantic: RELEVANCE_FLOOR },
  );

  const returned = ranked.map((row) => row.noteId);

  if (testCase.expect === null) {
    results.push({
      id: testCase.id,
      pass: returned.length === 0,
      detail: returned.length ? `returned ${returned.join(", ")}` : "stayed quiet",
      rank: null,
    });
    continue;
  }

  const rank = returned.indexOf(testCase.expect);
  results.push({
    id: testCase.id,
    pass: rank >= 0,
    detail: returned.length ? returned.join(" > ") : "nothing returned",
    rank: rank >= 0 ? rank + 1 : null,
  });
}

const passed = results.filter((row) => row.pass);
const answerable = results.filter((row) => row.rank !== null);
const meanReciprocalRank =
  answerable.reduce((sum, row) => sum + 1 / row.rank, 0) /
  Math.max(1, cases.filter((row) => row.expect !== null).length);

console.log(`\nretrieval eval — ${notes.length} notes, ${cases.length} questions\n`);
console.log("case                       result  rank  returned");

for (const result of results) {
  console.log(
    [
      result.id.padEnd(26),
      (result.pass ? "pass" : "FAIL").padEnd(7),
      String(result.rank ?? "-").padEnd(5),
      result.detail,
    ].join(" "),
  );
}

console.log(
  `\n${passed.length}/${results.length} passed · recall@${TOP_K} ${(
    answerable.length / Math.max(1, cases.filter((row) => row.expect !== null).length)
  ).toFixed(2)} · MRR ${meanReciprocalRank.toFixed(2)}\n`,
);

if (passed.length !== results.length) {
  process.exitCode = 1;
}
