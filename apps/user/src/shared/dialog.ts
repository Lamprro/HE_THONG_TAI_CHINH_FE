import { useEffect, useRef } from 'react';

const focusable = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex="0"]';

/** Modal keyboard contract: focus moves in, Tab stays inside, Escape closes, focus returns to the opener. */
export function useDialog(onClose: () => void) {
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); close.current(); return; }
      const box = dialog.current;
      if (event.key !== 'Tab' || !box) return;
      const controls = Array.from(box.querySelectorAll<HTMLElement>(focusable)).filter(el => el.checkVisibility());
      if (!controls.length) { event.preventDefault(); box.focus(); return; }
      const first = controls[0], last = controls[controls.length - 1], current = document.activeElement;
      const outside = !box.contains(current) || current === box;
      if (event.shiftKey && (outside || current === first)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (outside || current === last)) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); previous?.focus(); };
  }, []);
  return { ref: dialog, tabIndex: -1 } as const;
}
