import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import castCutout from "@/assets/app-banner-crowd.webp";
import skyArt from "@/assets/app-popup-sky.webp";
import { TOUR_STATE_EVENT } from "@/components/luo/DownloadTour";
import { WHATSAPP_PROMPT_CLOSED_EVENT } from "@/components/youku/WhatsAppPrompt";
import { isNativeApp, isTvApp } from "@/lib/native-app";
import { APP_BANNER_AUTO_EXIT_MS } from "./app-banner-timing";

const TOUR_KEY = "luofilm-download-tour-v3";
const MAX_WAIT_MS = 8_000;
/** Panel outline with the top-right and bottom-left corners cut, as on Youku's pop-up. */
const FRAME = "M46 52H502L532 82V514H76L46 484Z";

/** Keeps the pop-up from returning on in-app back-navigation within the same tab load. */
let shownThisLoad = false;

function isWebsiteOnly(): boolean {
  return !isNativeApp() && !isTvApp() && !/Electron/i.test(navigator.userAgent);
}

function tourInProgress(): boolean {
  try {
    const saved = JSON.parse(localStorage.getItem(TOUR_KEY) ?? "null") as { active?: boolean; done?: boolean } | null;
    return saved?.active === true && saved.done !== true;
  } catch {
    return false;
  }
}

/** Resolves when the picture is ready, or could not be loaded. */
function preload(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = src;
  });
}

/** Home page pop-up ad: waits for the page and its artwork, fades in over the page and closes itself, like Youku's. */
export function AppDownloadBanner({ pageReady }: { pageReady: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const [waited, setWaited] = useState(false);
  const ready = pageReady || waited;

  // The page normally says when its first slide is up; never wait longer than this for it.
  useEffect(() => {
    const timer = window.setTimeout(() => setWaited(true), MAX_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    window.dispatchEvent(new Event(WHATSAPP_PROMPT_CLOSED_EVENT));
  }, []);

  useEffect(() => {
    if (!ready || !isWebsiteOnly() || shownThisLoad) return;
    let cancelled = false;
    const show = () => {
      void Promise.all([preload(castCutout), preload(skyArt)]).then(() => {
        if (cancelled || shownThisLoad) return;
        shownThisLoad = true;
        setOpen(true);
      });
    };
    if (!tourInProgress()) show();
    const onTourState = (event: Event) => {
      if ((event as CustomEvent<{ active?: boolean }>).detail?.active !== true) show();
    };
    window.addEventListener(TOUR_STATE_EVENT, onTourState);
    return () => {
      cancelled = true;
      window.removeEventListener(TOUR_STATE_EVENT, onTourState);
    };
  }, [ready]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(close, APP_BANNER_AUTO_EXIT_MS);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    box.current?.focus({ preventScroll: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, close]);

  if (!open) return null;

  return (
    <div className="home-pop" role="dialog" aria-modal="true" aria-label="Download the MOVIE MAX App">
      <div ref={box} tabIndex={-1} className="home-pop-box">
        <Link to="/app" onClick={close} className="home-pop-art">
          <svg viewBox="0 0 576 576" className="home-pop-frame" aria-hidden>
            <defs>
              <clipPath id="home-pop-clip"><path d={FRAME} /></clipPath>
              <linearGradient id="home-pop-metal" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#8b5cf6" />
                <stop offset="0.45" stopColor="#4c1d95" />
                <stop offset="0.7" stopColor="#a78bfa" />
                <stop offset="1" stopColor="#5b21b6" />
              </linearGradient>
            </defs>
            <image href={skyArt} x="46" y="52" width="486" height="462" preserveAspectRatio="xMidYMin slice" clipPath="url(#home-pop-clip)" />
            <path d={FRAME} fill="none" stroke="#1e0a45" strokeWidth="16" />
            <path d={FRAME} fill="none" stroke="url(#home-pop-metal)" strokeWidth="11" />
            <path d={FRAME} fill="none" stroke="#2e1065" strokeWidth="3" />
            {[[494, 62], [522, 90], [56, 476], [84, 504]].map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="4.5" fill="#c4b5fd" stroke="#2e1065" strokeWidth="1.5" />
            ))}
          </svg>
          <img src={castCutout} alt="" className="home-pop-cast" width={920} height={920} draggable={false} />
          <span className="home-pop-copy block">
            <span className="home-pop-title block">Movie Max App</span>
            <span className="home-pop-sub block">
              Luo, Luganda, Teso &amp; global movies
              <br />
              Android &amp; PC · Watch offline
            </span>
          </span>
          <span className="home-pop-btn">
            <svg viewBox="0 0 280 72" preserveAspectRatio="none" aria-hidden>
              <path d="M18 3H262L277 20V52L262 69H18L3 52V20Z" fill="#c81e1e" stroke="#7c3aed" strokeWidth="6" />
              <path d="M22 10H258L270 23V49L258 62H22L10 49V23Z" fill="none" stroke="#ef6a5a" strokeWidth="1.5" />
            </svg>
            <span>Download</span>
          </span>
        </Link>
        <button type="button" aria-label="Close" onClick={close} className="home-pop-close">
          <X className="size-5" strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}
