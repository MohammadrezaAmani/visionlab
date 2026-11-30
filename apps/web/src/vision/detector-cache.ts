import { IdleSessionCache } from './session-cache';
import type { LocalDetector, Backend, DetectorModel } from './runtime';
// Keep only the last unused graph warm; a second active graph is still allowed
// for label review. This avoids retaining several large models in GPU memory.
const idle = new IdleSessionCache<LocalDetector>();
const key = (backend: Backend, model: DetectorModel) => `${backend}:${model}`;
export const takeDetector = (backend: Backend, model: DetectorModel) =>
  idle.take(key(backend, model));
export function parkDetector(detector: LocalDetector) {
  if (detector.reusable)
    idle.put(key(detector.requestedBackend, detector.model), detector);
  else detector.close();
}
export const clearIdleDetectors = () => idle.clear();
export function evictIdleModel(model: DetectorModel) {
  for (const backend of ['auto', 'CPU', 'GPU'] as const)
    idle.evict(key(backend, model));
}
if (typeof window !== 'undefined')
  window.addEventListener('pagehide', clearIdleDetectors);
