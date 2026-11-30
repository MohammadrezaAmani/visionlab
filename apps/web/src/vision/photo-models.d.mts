export type PhotoModelId =
  'tiny' | 'classification' | 'faces' | 'semantic' | 'ocr' | 'caption' | 'ram';
export type PhotoModelSpec = {
  id: PhotoModelId;
  label: string;
  assets: [string, string][];
};
export const photoModels: readonly PhotoModelSpec[];
export function photoModel(id: PhotoModelId): PhotoModelSpec;

export const tinyModelId: string;
export const semanticModelId: string;
export const captionModelId: string;
export const ocrLanguages: readonly string[];
export const photoFlags: readonly string[];
export function selectPhotoModels(args: readonly string[]): PhotoModelSpec[];
export function removablePhotoPaths(model: PhotoModelSpec): string[];
export function smallPhotoAsset(path: string): boolean;
