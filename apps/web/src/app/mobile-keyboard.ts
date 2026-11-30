export interface KeyboardViewport {
  layoutHeight: number;
  visualHeight: number;
  scale: number;
  editing: boolean;
}

export function isMobileKeyboardOpen({
  layoutHeight,
  visualHeight,
  scale,
  editing,
}: KeyboardViewport): boolean {
  if (
    !editing ||
    ![layoutHeight, visualHeight, scale].every(Number.isFinite) ||
    layoutHeight <= 0 ||
    visualHeight <= 0 ||
    Math.abs(scale - 1) > 0.05
  )
    return false;
  // Browser chrome and minor viewport changes must not hide navigation.
  return layoutHeight - visualHeight >= Math.max(120, layoutHeight * 0.18);
}
