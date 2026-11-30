/** The desktop profile is isolated from web/PWA builds. No Tauri JS dependency
 * enters the web bundle, and the native bridge is used only for explicit exports. */
export const desktopBuild = import.meta.env.MODE === 'desktop';
type Bridge = {
  core: {
    invoke: <T>(
      command: string,
      args: Uint8Array,
      options: { headers: Record<string, string> },
    ) => Promise<T>;
  };
};
function bridge() {
  return (window as Window & { __TAURI__?: Bridge }).__TAURI__;
}
export function desktopRuntime() {
  return desktopBuild && !!bridge()?.core?.invoke;
}
export function visionAppRoot() {
  return new URL(import.meta.env.BASE_URL, location.href).href;
}
export function visionAssetRoot() {
  return !desktopBuild && import.meta.env.VITE_VISION_ASSET_URL
    ? new URL(import.meta.env.VITE_VISION_ASSET_URL).href
    : new URL('vision-assets/', visionAppRoot()).href;
}
export async function saveLocalBlob(name: string, blob: Blob) {
  if (desktopRuntime())
    return bridge()!.core.invoke<boolean>(
      'save_export',
      new Uint8Array(await blob.arrayBuffer()),
      { headers: { 'x-vision-export-name': name } },
    );
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
