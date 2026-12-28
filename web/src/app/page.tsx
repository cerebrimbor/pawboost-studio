import { readFile } from "node:fs/promises";
import path from "node:path";
import App from "@/components/App";
import { createEngine, rankPets } from "@/lib/onnxEngine";
import { SAMPLE_RESCUE_PETS } from "@/lib/samplePets";

/** Runs the model once at build time, so the pets are in the page before any script loads. */
export default async function Page() {
  const model = (file: string) => readFile(path.join(process.cwd(), "public/models", file));
  const [meta, urgency, pawpularity] = await Promise.all([
    model("model_metadata.json"),
    model("urgency_model.onnx"),
    model("pawpularity_model.onnx"),
  ]);
  const engine = createEngine(JSON.parse(meta.toString()), new Uint8Array(urgency), new Uint8Array(pawpularity));
  return <App initialPets={rankPets(engine, SAMPLE_RESCUE_PETS)} metadata={engine.meta} />;
}
