import {
  editedImageName,
  imageRenderPlan,
  type ImageCrop,
  type ImageFormat,
  type ImageSize,
  type QuarterTurn,
} from './image-edit-model';
export type ImageEditRequest = {
  rotation: QuarterTurn;
  crop: ImageCrop;
  output: ImageSize;
  format: ImageFormat;
  quality: number;
  maxPixels?: number;
};
/** One output canvas, no intermediate rotated full-size canvas. */
export async function renderImageFile(
  file: File,
  url: string,
  request: ImageEditRequest,
  signal?: AbortSignal,
): Promise<File> {
  signal?.throwIfAborted();
  const image = new Image();
  image.src = url;
  await image.decode();
  signal?.throwIfAborted();
  const plan = imageRenderPlan(
    { width: image.naturalWidth, height: image.naturalHeight },
    request.rotation,
    request.crop,
    request.output,
    request.format,
    request.quality,
    request.maxPixels,
  );
  const canvas = document.createElement('canvas');
  try {
    canvas.width = plan.output.width;
    canvas.height = plan.output.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable');
    if (plan.format === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(...plan.matrix);
    ctx.drawImage(image, 0, 0);
    signal?.throwIfAborted();
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Image encoding failed'))),
        plan.format,
        plan.quality,
      ),
    );
    signal?.throwIfAborted();
    if (blob.type !== plan.format)
      throw new Error(`Browser cannot encode ${plan.format}`);
    return new File([blob], editedImageName(file.name, plan.format), {
      type: blob.type,
    });
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
