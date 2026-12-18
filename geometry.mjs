export const clamp = n => Math.max(0, Math.min(1, n));
export const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const distance = (a, b, aspect) => Math.hypot((a.x - b.x) * aspect, a.y - b.y);

export function smoothPoint(previous, target, dt) {
  const start = previous ?? target;
  const mix = 1 - Math.exp(-dt / 35);
  return {
    x: clamp(start.x + mix * (target.x - start.x)),
    y: clamp(start.y + mix * (target.y - start.y))
  };
}

export function describe(lm, aspect) {
  if (!lm || lm.length !== 21) return null;
  for (const p of lm) {
    if (!Number.isFinite(p?.x) || !Number.isFinite(p?.y)) return null;
  }
  const d = (i, j) => distance(lm[i], lm[j], aspect);
  // Use the larger dimension when the wrist or knuckles are foreshortened.
  const size = Math.max(d(0, 9), 1.12 * d(5, 17));
  if (size < 0.025) return null;
  const extended = i => d(0, i) > d(0, i - 2) + 0.18 * size &&
    d(i, i - 3) > 0.78 * (d(i, i - 2) + d(i - 2, i - 3));
  const index = extended(8), middle = extended(12);
  const ring = extended(16), pinky = extended(20);
  const open = index && middle && ring && pinky && d(8, 20) > 0.78 * size;
  const v = index && middle && !ring && !pinky && d(8, 12) > 0.32 * size;
  // A hand curled around a sphere may have bent fingertips. Require enough
  // fingertip reach to distinguish it from a closed fist or a two-finger seal.
  const cupped = open || (!v && [8, 12, 16, 20].filter(i =>
    d(0, i) - d(0, i - 3) > 0.21 * size).length >= 3);
  const raised = [8, 12].filter(i =>
    lm[0].y - lm[i].y > size && lm[i - 3].y - lm[i].y > 0.27 * size);
  const wrist = lm[0], base = midpoint(lm[5], lm[9]);
  const aim = {
    x: clamp(base.x + 0.35 * (base.x - wrist.x)),
    y: clamp(base.y + 0.35 * (base.y - wrist.y))
  };
  return {
    reach: [8, 12, 16, 20].map(i => d(0,i) / size),
    lm, size, open, cupped, v, raised, aim, center: midpoint(wrist, lm[9]),
    gap: d(4, 12) / size, thumb: d(0, 4) / size, middle: d(0, 12) / size
  };
}
