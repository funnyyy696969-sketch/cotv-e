/**
 * Original GRU equations (Cho et al., 2014, arXiv:1406.1078).
 * Used as a reusable sequence helper; not claimed as trained on Bengaluru
 * traffic because no verified sequence dataset is connected in Phase 4.
 */

export interface GruParams {
  Wz: number[][];
  Wr: number[][];
  Wh: number[][];
  Uz: number[][];
  Ur: number[][];
  Uh: number[][];
  bz: number[];
  br: number[];
  bh: number[];
}

export interface GruState {
  h: number[];
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function matVec(m: number[][], v: number[]): number[] {
  return m.map((row) => row.reduce((s, x, i) => s + x * v[i], 0));
}

function add(a: number[], b: number[]): number[] {
  return a.map((x, i) => x + b[i]);
}

function mul(a: number[], b: number[]): number[] {
  return a.map((x, i) => x * b[i]);
}

/** One GRU step: z = σ(Wz x + Uz h + bz), r = σ(Wr x + Ur h + br),
 * h~ = tanh(Wh x + Uh (r ⊙ h) + bh), h' = (1-z)⊙h + z⊙h~. */
export function gruStep(x: number[], h: number[], p: GruParams): GruState {
  const z = add(add(matVec(p.Wz, x), matVec(p.Uz, h)), p.bz).map(sigmoid);
  const r = add(add(matVec(p.Wr, x), matVec(p.Ur, h)), p.br).map(sigmoid);
  const rh = mul(r, h);
  const hTilde = add(add(matVec(p.Wh, x), matVec(p.Uh, rh)), p.bh).map(Math.tanh);
  const next = h.map((old, i) => (1 - z[i]) * old + z[i] * hTilde[i]);
  return { h: next };
}

export function gruSequence(inputs: number[][], h0: number[], p: GruParams): number[][] {
  const out: number[][] = [];
  let h = [...h0];
  for (const x of inputs) {
    h = gruStep(x, h, p).h;
    out.push([...h]);
  }
  return out;
}
