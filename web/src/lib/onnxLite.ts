/**
 * Minimal ONNX runner for the two small PawBoost Studio models.
 *
 * Both graphs only use Sub, Div, Gemm, Relu and Sigmoid, so a full WebAssembly
 * runtime (a 6 MB compressed download) is not needed. This file reads the .onnx
 * file directly and runs it in plain JavaScript, in the browser or at build time.
 * scripts/check-parity.mjs compares it with onnxruntime-web.
 */

interface Tensor {
  dims: number[];
  data: Float32Array;
}

interface OnnxNode {
  op: string;
  inputs: string[];
  outputs: string[];
}

export interface OnnxModel {
  inputName: string;
  outputName: string;
  nodes: OnnxNode[];
  weights: Map<string, Tensor>;
}

type Field = { no: number; value: number; bytes: Uint8Array | null };

function* readFields(buf: Uint8Array): Generator<Field> {
  let pos = 0;
  const varint = () => {
    let result = 0;
    let scale = 1;
    for (;;) {
      if (pos >= buf.length) throw new Error("Truncated ONNX file");
      const b = buf[pos++];
      result += (b & 0x7f) * scale;
      if (b < 0x80) return result;
      scale *= 128;
    }
  };
  while (pos < buf.length) {
    const key = varint();
    const no = Math.floor(key / 8);
    const wire = key % 8;
    if (wire === 0) {
      yield { no, value: varint(), bytes: null };
    } else if (wire === 2) {
      const len = varint();
      if (pos + len > buf.length) throw new Error("Truncated ONNX file");
      yield { no, value: 0, bytes: buf.subarray(pos, pos + len) };
      pos += len;
    } else if (wire === 1 || wire === 5) {
      const len = wire === 1 ? 8 : 4;
      yield { no, value: 0, bytes: buf.subarray(pos, pos + len) };
      pos += len;
    } else {
      throw new Error(`Unsupported ONNX wire type ${wire}`);
    }
  }
}

const text = (b: Uint8Array) => new TextDecoder().decode(b);

function parseTensor(buf: Uint8Array): { name: string; tensor: Tensor } {
  const dims: number[] = [];
  let name = "";
  let type = 0;
  let raw: Uint8Array | null = null;
  for (const f of readFields(buf)) {
    if (f.no === 1) {
      if (f.bytes) {
        // packed dims
        let v = 0;
        let scale = 1;
        for (const b of f.bytes) {
          v += (b & 0x7f) * scale;
          scale *= 128;
          if (b < 0x80) {
            dims.push(v);
            v = 0;
            scale = 1;
          }
        }
      } else dims.push(f.value);
    } else if (f.no === 2) type = f.value;
    else if (f.no === 8 && f.bytes) name = text(f.bytes);
    else if (f.no === 9) raw = f.bytes;
  }
  if (type !== 1 || !raw) throw new Error(`Unsupported tensor format for ${name}`);
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const data = new Float32Array(raw.byteLength / 4);
  for (let i = 0; i < data.length; i++) data[i] = view.getFloat32(i * 4, true);
  return { name, tensor: { dims, data } };
}

const SUPPORTED = new Set(["Sub", "Div", "Gemm", "Relu", "Sigmoid"]);

export function parseOnnx(bytes: Uint8Array): OnnxModel {
  let graph: Uint8Array | null = null;
  for (const f of readFields(bytes)) if (f.no === 7) graph = f.bytes;
  if (!graph) throw new Error("ONNX file has no graph");

  const model: OnnxModel = { inputName: "", outputName: "", nodes: [], weights: new Map() };
  const valueName = (buf: Uint8Array) => {
    for (const f of readFields(buf)) if (f.no === 1 && f.bytes) return text(f.bytes);
    return "";
  };
  for (const f of readFields(graph)) {
    if (!f.bytes) continue;
    if (f.no === 1) {
      const node: OnnxNode = { op: "", inputs: [], outputs: [] };
      for (const n of readFields(f.bytes)) {
        if (!n.bytes) continue;
        if (n.no === 1) node.inputs.push(text(n.bytes));
        else if (n.no === 2) node.outputs.push(text(n.bytes));
        else if (n.no === 4) node.op = text(n.bytes);
        else if (n.no === 5) throw new Error(`Attributes on ${node.op} are not supported`);
      }
      if (!SUPPORTED.has(node.op)) throw new Error(`Unsupported ONNX op ${node.op}`);
      model.nodes.push(node);
    } else if (f.no === 5) {
      const { name, tensor } = parseTensor(f.bytes);
      model.weights.set(name, tensor);
    } else if (f.no === 11) model.inputName = valueName(f.bytes);
    else if (f.no === 12) model.outputName = valueName(f.bytes);
  }
  return model;
}

/** Runs one row through the model and returns the single output value. */
export function runOnnx(model: OnnxModel, input: Float32Array): number {
  const values = new Map<string, Float32Array>([[model.inputName, input]]);
  const get = (name: string) => {
    const v = values.get(name) ?? model.weights.get(name)?.data;
    if (!v) throw new Error(`Missing ONNX value ${name}`);
    return v;
  };
  for (const node of model.nodes) {
    const x = get(node.inputs[0]);
    let out: Float32Array;
    if (node.op === "Gemm") {
      const w = model.weights.get(node.inputs[1]);
      if (!w || w.dims[0] !== x.length) throw new Error("Input size does not match the model");
      const [rows, cols] = w.dims;
      out = Float32Array.from(get(node.inputs[2]));
      for (let c = 0; c < cols; c++) {
        let sum = out[c];
        for (let r = 0; r < rows; r++) sum += x[r] * w.data[r * cols + c];
        out[c] = sum;
      }
    } else if (node.op === "Relu") out = x.map((v) => Math.max(0, v));
    else if (node.op === "Sigmoid") out = x.map((v) => 1 / (1 + Math.exp(-v)));
    else {
      const y = get(node.inputs[1]);
      if (y.length !== x.length) throw new Error("Input size does not match the model");
      out = node.op === "Sub" ? x.map((v, i) => v - y[i]) : x.map((v, i) => v / y[i]);
    }
    values.set(node.outputs[0], out);
  }
  return get(model.outputName)[0];
}
