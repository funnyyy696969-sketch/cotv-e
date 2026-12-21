import { writeFileSync } from "node:fs";
import { runMultiSeedExperiment } from "../src/lib/cotve/experiments";

function arg(name: string): string | null {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : null;
}

const seedsArg = arg("seeds");
const seeds = seedsArg ? seedsArg.split(",").map((s) => Number(s.trim())) : [1, 2, 3, 4, 5];
if (seeds.some((s) => !Number.isInteger(s))) throw new Error("--seeds must be comma-separated integers");
const budgetArg = arg("budget");
const scenarioBudgetS = budgetArg === null ? null : Number(budgetArg);
if (scenarioBudgetS !== null && (!Number.isFinite(scenarioBudgetS) || scenarioBudgetS <= 0)) {
  throw new Error("--budget must be a positive number");
}
const trainBudgetArg = arg("train-budget");
const trainBudgetMs = trainBudgetArg === null ? 0 : Number(trainBudgetArg);
if (!Number.isFinite(trainBudgetMs) || trainBudgetMs < 0) throw new Error("--train-budget must be non-negative");

const outArg = arg("out");
const originalLog = console.log;
console.log = () => {}; // keep the JSON output machine-readable
let result;
try {
  result = runMultiSeedExperiment({ seeds, scenarioBudgetS, trainBudgetMs });
} finally {
  console.log = originalLog;
}
const text = JSON.stringify(result, null, 2) + "\n";
if (outArg) writeFileSync(outArg, text);
else console.log(text);
