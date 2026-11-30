export type ImageSize = { width: number; height: number };
export type ImageCrop = ImageSize & { x: number; y: number };
export type ImageFormat = 'image/png' | 'image/jpeg' | 'image/webp';
export type QuarterTurn = 0 | 90 | 180 | 270;
export const imageFormats: readonly ImageFormat[] = [
  'image/png',
  'image/jpeg',
  'image/webp',
];
export const defaultOutputPixels = 32_000_000;
function positiveInteger(n: number) {
  return Number.isSafeInteger(n) && n > 0;
}
export function rotatedSize(size: ImageSize, rotation: QuarterTurn): ImageSize {
  if (
    !positiveInteger(size.width) ||
    !positiveInteger(size.height) ||
    ![0, 90, 180, 270].includes(rotation)
  )
    throw new Error('Invalid source size or rotation');
  return rotation === 90 || rotation === 270
    ? { width: size.height, height: size.width }
    : { ...size };
}
export function fitImage(
  size: ImageSize,
  axis: 'width' | 'height',
  amount: number,
): ImageSize {
  if (
    !positiveInteger(size.width) ||
    !positiveInteger(size.height) ||
    !positiveInteger(amount)
  )
    throw new Error('Invalid image dimensions');
  return axis === 'width'
    ? {
        width: amount,
        height: Math.max(1, Math.round((amount * size.height) / size.width)),
      }
    : {
        height: amount,
        width: Math.max(1, Math.round((amount * size.width) / size.height)),
      };
}
export function imageRenderPlan(
  source: ImageSize,
  rotation: QuarterTurn,
  crop: ImageCrop,
  output: ImageSize,
  format: ImageFormat,
  quality: number,
  maxPixels = defaultOutputPixels,
) {
  const bounds = rotatedSize(source, rotation);
  if (
    ![crop.x, crop.y, crop.width, crop.height].every(Number.isSafeInteger) ||
    crop.x < 0 ||
    crop.y < 0 ||
    crop.width <= 0 ||
    crop.height <= 0 ||
    crop.x + crop.width > bounds.width ||
    crop.y + crop.height > bounds.height
  )
    throw new Error('Crop is outside the rotated image');
  if (
    !positiveInteger(output.width) ||
    !positiveInteger(output.height) ||
    !positiveInteger(maxPixels) ||
    output.width > maxPixels / output.height
  )
    throw new Error('Output dimensions exceed the configured pixel budget');
  if (
    !imageFormats.includes(format) ||
    !Number.isFinite(quality) ||
    quality < 0 ||
    quality > 1
  )
    throw new Error('Invalid encoding options');
  // Source -> rotated image -> crop -> resized output. Quarter turns use exact integer matrices.
  const [a, b, c, d, e, f] =
    rotation === 90
      ? [0, 1, -1, 0, source.height, 0]
      : rotation === 180
        ? [-1, 0, 0, -1, source.width, source.height]
        : rotation === 270
          ? [0, -1, 1, 0, 0, source.width]
          : [1, 0, 0, 1, 0, 0];
  const sx = output.width / crop.width,
    sy = output.height / crop.height;
  return {
    output: { ...output },
    format,
    quality,
    matrix: [
      a! * sx,
      b! * sy,
      c! * sx,
      d! * sy,
      (e! - crop.x) * sx,
      (f! - crop.y) * sy,
    ] as [number, number, number, number, number, number],
  };
}
export function editedImageName(name: string, format: ImageFormat) {
  const extension =
    format === 'image/jpeg' ? 'jpg' : format === 'image/webp' ? 'webp' : 'png';
  return `${name.replace(/\.[^.]+$/, '') || 'image'}-edited.${extension}`;
}
