/**
 * 2026-12-25 — ONE MODEL SESSION AS A FUNCTION: tensors in, tensors out. The model integrations (`swiftf0.ts`, `salience.ts`,
 * `nsfHifigan.ts`, `denoise.ts`, `mms.ts`) are written against `ModelRunner`, so the same code runs in the ORT worker (wrapping an
 * `InferenceSession` of onnxruntime-web) and in the Node checks (ORT's WASM backend in Node). Pure types and two helpers.
 */

export type TensorType = 'float32' | 'float64' | 'int64' | 'int32';

export interface TensorData {
  readonly type: TensorType;
  readonly data: Float32Array | Float64Array | BigInt64Array | Int32Array;
  readonly dims: readonly number[];
}

export type Feeds = Readonly<Record<string, TensorData>>;
export type Outputs = Readonly<Record<string, TensorData>>;

/** Run one session. Feeds may be handed over (transferred); do not reuse their buffers after the call. */
export type ModelRunner = (feeds: Feeds) => Promise<Outputs>;

export const f32 = (data: Float32Array, dims: readonly number[]): TensorData => ({ type: 'float32', data, dims });

/** An output as float32 (float64 outputs, such as SwiftF0's pitch, are converted). */
export function out32(outputs: Outputs, name: string): Float32Array {
  const o = outputs[name];
  if (o === undefined) throw new Error(`model output ${name} is missing`);
  if (o.data instanceof Float32Array) return o.data;
  if (o.data instanceof Float64Array) return Float32Array.from(o.data);
  throw new Error(`model output ${name} is ${o.type}, not a float tensor`);
}
