import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";

export type HoverAnchorProps = {
  ref: Ref<HTMLAnchorElement>;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onFocus: () => void;
  onBlur: () => void;
};

/**
 * Youku-style expanded card: resting the mouse (or keyboard focus) on a poster
 * floats a larger card over it. Touch and narrow screens never open it.
 */
export function HoverPreview({ label, content, children }: { label: string; content: () => ReactNode; children: (anchor: HoverAnchorProps) => ReactNode }) {
  const anchor = useRef<HTMLAnchorElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
  };
  const close = () => {
    cancel();
    timer.current = setTimeout(() => setAt(null), 150);
  };
  const open = () => {
    if (!window.matchMedia("(hover: hover) and (min-width: 768px)").matches) return;
    cancel();
    timer.current = setTimeout(() => {
      const rect = anchor.current?.getBoundingClientRect();
      if (!rect) return;
      setAt({
        left: Math.max(12, Math.min(window.innerWidth - 402, rect.left + rect.width / 2 - 195)),
        top: Math.max(76, Math.min(window.innerHeight - 470, rect.top - 24)),
      });
    }, 250);
  };

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  useEffect(() => {
    if (!at) return;
    const dismiss = () => setAt(null);
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    // Scrolling inside the card itself (its clipped cover) must not close it.
    const scroll = (event: Event) => {
      if (event.target instanceof Node && card.current?.contains(event.target)) return;
      dismiss();
    };
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", dismiss);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("keydown", key);
    };
  }, [at]);

  return (
    <>
      {children({ ref: anchor, onMouseEnter: open, onMouseLeave: close, onFocus: open, onBlur: close })}
      {at &&
        createPortal(
          <div
            ref={card}
            role="region"
            aria-label={`Preview ${label}`}
            onMouseEnter={cancel}
            onMouseLeave={close}
            onFocus={cancel}
            onBlur={close}
            className="movie-hover-preview fixed z-[60]"
            style={at}
          >
            {content()}
          </div>,
          document.body,
        )}
    </>
  );
}
