import { useEffect, useState } from 'react';
import { isMobileKeyboardOpen } from './mobile-keyboard';

function isEditing(element: Element | null): boolean {
  if (!(element instanceof HTMLElement)) return false;
  if (element.isContentEditable) return true;
  if (element instanceof HTMLTextAreaElement)
    return !element.disabled && !element.readOnly;
  return (
    element instanceof HTMLInputElement &&
    !element.disabled &&
    !element.readOnly &&
    ['text', 'search', 'email', 'url', 'tel', 'password', 'number'].includes(
      element.type,
    )
  );
}

export function useMobileKeyboard(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const mobile = window.matchMedia('(max-width: 740px)');
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        setOpen(
          mobile.matches &&
            isMobileKeyboardOpen({
              layoutHeight: window.innerHeight,
              visualHeight: viewport.height,
              scale: viewport.scale,
              editing: isEditing(document.activeElement),
            }),
        ),
      );
    };
    viewport.addEventListener('resize', update);
    window.addEventListener('resize', update);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);
    mobile.addEventListener('change', update);
    update();
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener('resize', update);
      window.removeEventListener('resize', update);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
      mobile.removeEventListener('change', update);
    };
  }, []);
  return open;
}
