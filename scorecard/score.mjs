// Re-score an offline run without calling a model or executing a tool.
import { readFileSync, writeFileSync } from 'node:fs';
import { score, markdown } from './metrics.mjs';
const load = (p) => JSON.parse(readFileSync(p, 'utf8'));
const { cases, traces } = load('out/run.json');
const costs = load(process.argv[2] ?? 'scorecard/costs.json');
const scores = score(cases, traces, costs);
writeFileSync('out/scores.json', JSON.stringify({ costs, scores }, null, 2) + '\n');
const card = markdown(scores);
writeFileSync('out/scorecard.md', card);
console.log(card);
