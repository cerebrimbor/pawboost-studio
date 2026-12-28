// Compares src/lib/onnxLite.ts with onnxruntime-web on random inputs.
// Run: npm i --no-save onnxruntime-web && node --experimental-strip-types scripts/check-parity.mjs
import { readFileSync } from "node:fs";
import * as ort from "onnxruntime-web";
import { parseOnnx, runOnnx } from "../src/lib/onnxLite.ts";

ort.env.wasm.numThreads = 1;
let failed = false;
for (const [file, n] of [["urgency_model", 19], ["pawpularity_model", 12]]) {
  const bytes = new Uint8Array(readFileSync(new URL(`../public/models/${file}.onnx`, import.meta.url)));
  const lite = parseOnnx(bytes);
  const session = await ort.InferenceSession.create(bytes);
  let worst = 0;
  for (let i = 0; i < 2000; i++) {
    const x = Float32Array.from({ length: n }, () => (i % 2 ? Math.round(Math.random()) : Math.random() * 6 - 1));
    const res = await session.run({ float_input: new ort.Tensor("float32", x, [1, n]) });
    worst = Math.max(worst, Math.abs(res[session.outputNames[0]].data[0] - runOnnx(lite, x)));
  }
  const ok = worst < 1e-4;
  failed ||= !ok;
  console.log(`${file}: largest difference over 2000 inputs = ${worst.toExponential(2)} ${ok ? "OK" : "FAIL"}`);
}
process.exit(failed ? 1 : 0);
