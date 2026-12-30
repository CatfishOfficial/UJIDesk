import { useEffect, useState, type RefObject } from 'react';

/**
 * Whether an element can be seen: false in a minimized window, behind the open
 * window on a phone, or scrolled away. Moving pictures rest until it's true.
 */
export function watchOnScreen(el: Element, onChange: (on: boolean) => void): () => void {
  if (typeof IntersectionObserver === 'undefined') return () => {};
  const io = new IntersectionObserver((list) => onChange(list[list.length - 1].isIntersecting));
  io.observe(el);
  return () => io.disconnect();
}

export function useOnScreen(ref: RefObject<Element>): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => (ref.current ? watchOnScreen(ref.current, setOn) : undefined), [ref]);
  return on;
}
