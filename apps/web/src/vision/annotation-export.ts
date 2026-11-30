import type { Detection } from './model.ts';
import { boundedBox } from './annotations.ts';
export type DatasetFormat = 'yolo' | 'coco' | 'voc' | 'labelme' | 'svg';
const xml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
const json = (value: unknown) => JSON.stringify(value, null, 2);
export function datasetFiles(
  format: DatasetFormat,
  rows: Detection[],
  imageName: string,
  preview: { width: number; height: number },
  original: { width: number; height: number },
): Record<string, string> {
  const { width: w, height: h } = original;
  if (
    ![w, h, preview.width, preview.height].every(
      (v) => Number.isFinite(v) && v > 0,
    )
  )
    throw new Error('Invalid image dimensions');
  const file = imageName.split(/[\\/]/).pop() || 'image.png',
    stem = file.replace(/\.[^.]+$/, '') || 'image';
  const items = rows.map((row) => ({
    ...row,
    box: boundedBox(
      {
        x: (row.box.x * w) / preview.width,
        y: (row.box.y * h) / preview.height,
        width: (row.box.width * w) / preview.width,
        height: (row.box.height * h) / preview.height,
      },
      w,
      h,
    ),
  }));
  const classes = [...new Set(items.map((row) => row.label))].sort();
  const classId = (label: string) => classes.indexOf(label);
  if (format === 'yolo')
    return {
      [`labels/${stem}.txt`]:
        items
          .map(({ label, box: b }) =>
            [
              classId(label),
              (b.x + b.width / 2) / w,
              (b.y + b.height / 2) / h,
              b.width / w,
              b.height / h,
            ]
              .map((v, i) => (i ? v.toFixed(8) : String(v)))
              .join(' '),
          )
          .join('\n') + (items.length ? '\n' : ''),
      'classes.txt': classes.join('\n') + (classes.length ? '\n' : ''),
    };
  if (format === 'coco')
    return {
      [`${stem}.coco.json`]: json({
        images: [{ id: 1, file_name: file, width: w, height: h }],
        categories: classes.map((name, id) => ({
          id: id + 1,
          name,
          supercategory: '',
        })),
        annotations: items.map(({ label, box: b }, id) => ({
          id: id + 1,
          image_id: 1,
          category_id: classId(label) + 1,
          bbox: [b.x, b.y, b.width, b.height],
          area: b.width * b.height,
          iscrowd: 0,
        })),
      }),
    };
  if (format === 'labelme')
    return {
      [`${stem}.json`]: json({
        version: '5.0.0',
        flags: {},
        shapes: items.map(({ label, box: b }) => ({
          label,
          points: [
            [b.x, b.y],
            [b.x + b.width, b.y + b.height],
          ],
          group_id: null,
          shape_type: 'rectangle',
          flags: {},
        })),
        imagePath: file,
        imageData: null,
        imageHeight: h,
        imageWidth: w,
      }),
    };
  if (format === 'voc')
    return {
      [`${stem}.xml`]: `<?xml version="1.0" encoding="UTF-8"?>\n<annotation><filename>${xml(file)}</filename><size><width>${w}</width><height>${h}</height><depth>3</depth></size>${items.map(({ label, box: b }) => `<object><name>${xml(label)}</name><pose>Unspecified</pose><truncated>0</truncated><difficult>0</difficult><bndbox><xmin>${Math.floor(b.x) + 1}</xmin><ymin>${Math.floor(b.y) + 1}</ymin><xmax>${Math.ceil(b.x + b.width)}</xmax><ymax>${Math.ceil(b.y + b.height)}</ymax></bndbox></object>`).join('')}</annotation>`,
    };
  if (format === 'svg')
    return {
      [`${stem}.svg`]: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${items.map(({ label, box: b, id }) => `<g><title>${xml(id)} ${xml(label)}</title><rect x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" fill="none" stroke="#888888" stroke-width="2"/></g>`).join('')}</svg>`,
    };
  throw new Error('Unknown dataset format');
}
