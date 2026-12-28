// Behaviour checks. Run: node --experimental-strip-types --import ./scripts/ts-loader.mjs scripts/check-logic.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calibrate, createEngine, engineerUrgencyVector, rankPets, scoreUrgency } from "../src/lib/onnxEngine.ts";
import { validateCampaign, runAntiAbuseChecks } from "../src/lib/antiAbuse.ts";
import { mainCosts, sentence } from "../src/lib/format.ts";
import { SAMPLE_RESCUE_PETS } from "../src/lib/samplePets.ts";
const f = (n) => readFileSync(new URL(`../public/models/${n}`, import.meta.url));
const engine = createEngine(JSON.parse(f("model_metadata.json")), new Uint8Array(f("urgency_model.onnx")), new Uint8Array(f("pawpularity_model.onnx")));
for (const p of rankPets(engine, SAMPLE_RESCUE_PETS)) {
  console.log(p.profile.input.name.padEnd(14), p.result.priorityIndex, p.result.probability.toFixed(3), `RM${p.profile.raisedRm}/${p.goalRm}`, p.result.reason);
  assert.equal(p.goalRm, p.result.goalBreakdown.reduce((s, b) => s + b.amountRm, 0));
}
const names = engine.meta.urgency_model.features;
const vec = engineerUrgencyVector({ ...SAMPLE_RESCUE_PETS[0].input, species: "cat", state: "Selangor", feeRm: 0 });
assert.equal(vec.length, names.length);
assert.deepEqual([names[0], vec[0], names.at(-1), vec.at(-1), names[14], vec[14]], ["is_cat", 1, "is_klang_valley", 1, "health_injury", 1]);
const base = SAMPLE_RESCUE_PETS[0].input;
const a = scoreUrgency(engine, { ...base, photoAmt: 0, description: "" });
const b = scoreUrgency(engine, { ...base, photoAmt: 10 });
assert.equal(a.priorityIndex, b.priorityIndex, "photo count and story must not change the ranking");
const ok = { shelterName: "S", goalRm: 450, estimateRm: 600, photoCount: 1 };
assert.deepEqual(validateCampaign(base, ok), {});
const bad = (i, o) => Object.keys(validateCampaign({ ...base, ...i }, { ...ok, ...o }));
assert.deepEqual(bad({ name: " " }), ["name"]);
for (const goalRm of [-500, 0, 49, 50000, null, NaN]) assert.deepEqual(bad({}, { goalRm }), ["goal"]);
assert.deepEqual(bad({ description: "short" }), ["story"]);
for (const s of ["pay me at http://bit.ly/x please thanks", "please whatsapp me to send the money", "transfer to 1234567890 maybank thanks"]) assert.deepEqual(bad({ description: s }), ["story"]);
assert.deepEqual(bad({}, { photoCount: 0 }), ["photo"]);
const g = (o) => runAntiAbuseChecks({ errors: {}, honeypotFilled: false, photoHashes: ["ff00ff00ff00ff00"], seenHashes: [], submissionsThisSession: 0, ...o }).ok;
assert.equal(g({}), true);
assert.equal(g({ photoHashes: [] }), false);
assert.equal(g({ seenHashes: ["ff00ff00ff00ff01"] }), false);
assert.equal(g({ honeypotFilled: true }), false);
assert.equal(g({ submissionsThisSession: 5 }), false);
assert.equal(g({ seenHashes: null }), false, "must wait until the other photos are read");
assert.equal(g({ photoHashes: ["ff00ff00ff00ff00", "ff00ff00ff00ff00"] }), false, "same photo twice in one campaign");
assert.equal(g({ photoHashes: ["ff00ff00ff00ff00", "ff00ff00ff00ff1f"] }), true, "two similar photos of one pet are fine");
const bin = (predicted, actual) => ({ bin: "", count: 100, predicted, actual });
for (const bins of [[bin(0, 0.1), bin(0.5, 0.4)], [bin(0.3, 0.2), bin(0.3, 0.25), bin(0.6, 0.5)], []]) {
  for (const raw of [0, 0.3, 0.45, 1]) assert.ok(Number.isFinite(calibrate(raw, bins)));
}
assert.equal(sentence("A story..."), "A story...");
assert.equal(mainCosts([{ item: "Food", amountRm: 1 }, { item: "Surgery", amountRm: 9 }]), "Surgery and food");
console.log("All logic checks passed");
