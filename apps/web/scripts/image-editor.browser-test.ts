import { renderImageFile } from '../src/template/forms/image-render';
/** Synthetic pixels are exclusively a test fixture. Checks actual browser encoding/decoding. */
export async function runImageEditorBrowserTest() {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 2;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ff0000';
  ctx.fillRect(0, 0, 2, 2);
  ctx.fillStyle = '#0000ff';
  ctx.fillRect(2, 0, 2, 2);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Fixture encode failed'))),
      'image/png',
    ),
  );
  const file = new File([blob], 'fixture.png', { type: 'image/png' }),
    url = URL.createObjectURL(file);
  try {
    const output = await renderImageFile(file, url, {
      rotation: 90,
      crop: { x: 0, y: 2, width: 2, height: 2 },
      output: { width: 4, height: 4 },
      format: 'image/png',
      quality: 1,
    });
    const result = await createImageBitmap(output);
    try {
      if (
        result.width !== 4 ||
        result.height !== 4 ||
        output.type !== 'image/png'
      )
        throw new Error('Unexpected result dimensions or type');
      canvas.width = 4;
      canvas.height = 4;
      ctx.drawImage(result, 0, 0);
      const pixel = ctx.getImageData(2, 2, 1, 1).data;
      if (
        pixel[0] !== 0 ||
        pixel[1] !== 0 ||
        pixel[2] !== 255 ||
        pixel[3] !== 255
      )
        throw new Error(`Unexpected cropped pixel ${Array.from(pixel)}`);
    } finally {
      result.close();
    }
    const controller = new AbortController();
    controller.abort();
    let aborted = false;
    try {
      await renderImageFile(
        file,
        url,
        {
          rotation: 0,
          crop: { x: 0, y: 0, width: 4, height: 2 },
          output: { width: 4, height: 2 },
          format: 'image/png',
          quality: 1,
        },
        controller.signal,
      );
    } catch (e) {
      aborted = e instanceof DOMException && e.name === 'AbortError';
    }
    if (!aborted) throw new Error('Abort failed');
    return { passed: true, width: 4, height: 4, bytes: output.size };
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = 0;
    canvas.height = 0;
  }
}
