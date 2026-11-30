import type { PhotoTag } from './photo-catalog.ts';
export function packRamRGB(rgba: Uint8ClampedArray, out: Float32Array) {
  const n = 384 * 384;
  if (rgba.length !== n * 4 || out.length !== n * 3)
    throw Error('RAM++ input shape mismatch');
  const mean = [0.485, 0.456, 0.406],
    std = [0.229, 0.224, 0.225];
  for (let c = 0; c < 3; c++)
    for (let i = 0; i < n; i++)
      out[c * n + i] = (rgba[4 * i + c]! / 255 - mean[c]!) / std[c]!;
}
export function ramTags(
  logits: ArrayLike<number>,
  labels: readonly string[],
  thresholds: readonly number[],
): PhotoTag[] {
  if (
    logits.length !== 4585 ||
    labels.length !== 4585 ||
    thresholds.length !== 4585 ||
    !thresholds.every((t) => Number.isFinite(t) && t >= 0 && t <= 1)
  )
    throw Error('RAM++ output vocabulary mismatch');
  const tags: PhotoTag[] = [];
  for (let i = 0; i < logits.length; i++) {
    const logit = logits[i]!,
      label = labels[i]?.trim(),
      threshold = thresholds[i]!;
    if (!label || !Number.isFinite(logit) || threshold >= 1) continue;
    const score = 1 / (1 + Math.exp(-logit));
    if (score > threshold)
      tags.push({ label, score, source: 'ram', group: 'content' });
  }
  return tags.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
}
