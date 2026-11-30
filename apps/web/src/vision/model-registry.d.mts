export type DetectorModel =
  | 'lite0'
  | 'lite2'
  | 'ssd-mobilenet-v2'
  | 'yolox-nano'
  | 'yolox-tiny'
  | 'yolox-s'
  | 'yolox-m'
  | 'yolox-l'
  | 'yolox-darknet'
  | 'yolox-x';
export type BackendKind = 'CPU' | 'GPU';
type Common = {
  id: DetectorModel;
  label: string;
  inputEdge: number;
  targetScores: boolean;
  optional: boolean;
};
export type ModelSpec = Common &
  (
    | {
        family: 'mediapipe';
        files: Record<BackendKind, string>;
        urls: Record<BackendKind, string>;
      }
    | {
        family: 'yolox';
        file: string;
        url: string;
        parameters: number;
        map: number;
        sha256?: string;
      }
  );
export const models: readonly ModelSpec[];
export function detectorSpec(id: DetectorModel): ModelSpec;
export function modelOptionLabel(model: ModelSpec): string;
export function supportsTarget(id: DetectorModel | 'auto'): boolean;
export function modelAssets(model: ModelSpec): [string, string][];
export function selectModelAssets(args: string[]): ModelSpec[];
export function installedModelIds(manifest: unknown): DetectorModel[];
