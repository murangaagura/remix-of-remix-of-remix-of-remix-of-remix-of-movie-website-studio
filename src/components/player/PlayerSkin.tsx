/**
 * Our own player controls, drawn over a plain <video>: title on top, previous / play / next in the
 * middle, a red progress line, and a rounded action bar at the bottom.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ListVideo, Maximize, Minimize, Pause, Play, Settings, SkipBack, SkipForward, Volume2, VolumeX } from "lucide-react";

export type SkinAction = { key: string; label: string; icon: ReactNode; onClick: () => void; active?: boolean };

/** Picture sizes the viewer can switch between, shown in the settings menu. */
export type SkinQuality = { items: { key: string; label: string }[]; active: string; onPick: (key: string) => void };

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
const HIDE_MS = 3000;

export const clock = (s: number) => {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(Math.floor(s % 60)).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
};

export function PlayerSkin({
  video,
  frame,
  title,
  subtitle,
  live,
  onPrev,
  onNext,
  onMore,
  actions = [],
  quality,
}: {
  video: RefObject<HTMLVideoElement | null>;
  /** Element that goes full screen (the video plus these controls). */
  frame: RefObject<HTMLElement | null>;
  title?: string | undefined;
  subtitle?: string | undefined;
  live?: boolean;
  onPrev?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
  onMore?: (() => void) | undefined;
  actions?: SkinAction[];
  quality?: SkinQuality | undefined;
}) {
  const [paused, setPaused] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [full, setFull] = useState(false);
  const [shown, setShown] = useState(true);
  const [menu, setMenu] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const sync = () => {
      setPaused(v.paused);
      setTime(v.currentTime);
      setDuration(Number.isFinite(v.duration) ? v.duration : 0);
      setMuted(v.muted || v.volume === 0);
      setRate(v.playbackRate);
    };
    const events = ["play", "pause", "timeupdate", "durationchange", "volumechange", "ratechange", "loadedmetadata", "emptied"];
    events.forEach((e) => v.addEventListener(e, sync));
    sync();
    const onFull = () => setFull(document.fullscreenElement === frame.current);
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      events.forEach((e) => v.removeEventListener(e, sync));
      document.removeEventListener("fullscreenchange", onFull);
    };
  }, [video, frame]);

  const wake = useCallback(() => {
    setShown(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setShown(false), HIDE_MS);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const visible = shown || paused || menu;
  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
    wake();
  };
  const toggleFull = () => {
    const el = frame.current as (HTMLElement & { webkitRequestFullscreen?: () => void }) | null;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (el.requestFullscreen) void el.requestFullscreen().catch(() => {});
    else (video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null)?.webkitEnterFullscreen?.();
  };
  const seekable = !live && duration > 0;
  const pct = seekable ? Math.min(100, (time / duration) * 100) : 0;

  return (
    <div
      className="pskin"
      data-visible={visible}
      onMouseMove={wake}
      onTouchStart={wake}
      onMouseLeave={() => !paused && setShown(false)}
    >
      <button type="button" className="pskin-surface" aria-label={paused ? "Play" : "Pause"} onClick={toggle} onDoubleClick={toggleFull} />

      <div className="pskin-top">
        <div className="min-w-0 flex-1">
          {title && <p className="truncate text-sm font-semibold sm:text-base">{title}</p>}
          {subtitle && <p className="truncate text-xs opacity-75">{subtitle}</p>}
        </div>
        <button type="button" className="pskin-icon" aria-label={muted ? "Turn sound on" : "Mute"} onClick={() => { const v = video.current; if (v) v.muted = !v.muted; }}>
          {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
        </button>
        {!live && (
          <div className="relative">
            <button type="button" className="pskin-icon" aria-label={quality ? "Speed and quality" : "Playback speed"} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
              <Settings className="size-5" />
            </button>
            {menu && (
              <ul className="pskin-menu" role="menu" aria-label={quality ? "Speed and quality" : "Playback speed"}>
                {quality?.items.map((q) => (
                  <li key={q.key}>
                    <button type="button" role="menuitemradio" aria-checked={q.key === quality.active} className="pskin-menu-item" onClick={() => { quality.onPick(q.key); setMenu(false); }}>
                      {q.label}
                    </button>
                  </li>
                ))}
                {quality && <li role="separator" className="pskin-menu-line" />}
                {RATES.map((r) => (
                  <li key={r}>
                    <button type="button" role="menuitemradio" aria-checked={r === rate} className="pskin-menu-item" onClick={() => { const v = video.current; if (v) v.playbackRate = r; setMenu(false); }}>
                      {r === 1 ? "Normal" : `${r}×`}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="pskin-center">
        {onPrev && <button type="button" className="pskin-round" aria-label="Previous" onClick={onPrev}><SkipBack className="size-6 fill-current" /></button>}
        <button type="button" className="pskin-round pskin-round-lg" aria-label={paused ? "Play" : "Pause"} onClick={toggle}>
          {paused ? <Play className="size-8 fill-current" /> : <Pause className="size-8 fill-current" />}
        </button>
        {onNext && <button type="button" className="pskin-round" aria-label="Next" onClick={onNext}><SkipForward className="size-6 fill-current" /></button>}
      </div>

      <div className="pskin-bottom">
        <div className="flex items-end justify-between gap-2">
          <span className="pskin-chip">
            {live ? <><i className="pskin-live-dot" /> LIVE</> : `${clock(time)} / ${clock(duration)}`}
          </span>
          <button type="button" className="pskin-round pskin-round-sm" aria-label={full ? "Exit full screen" : "Full screen"} onClick={toggleFull}>
            {full ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
          </button>
        </div>
        <div className="pskin-track" data-live={live ? "true" : undefined}>
          <span className="pskin-fill" style={{ width: live ? "100%" : `${pct}%` }} />
          {seekable && <span className="pskin-dot" style={{ left: `${pct}%` }} />}
          {seekable && (
            <input
              type="range"
              aria-label="Seek"
              min={0}
              max={duration}
              step="any"
              value={time}
              onChange={(e) => { const v = video.current; if (v) v.currentTime = Number(e.target.value); wake(); }}
              className="pskin-seek"
            />
          )}
        </div>
        {(actions.length > 0 || onMore) && (
          <div className="flex items-center justify-between gap-2">
            <div className="pskin-bar">
              {actions.map((a) => (
                <button key={a.key} type="button" aria-label={a.label} title={a.label} aria-pressed={a.active} className="pskin-icon" data-active={a.active ? "true" : undefined} onClick={a.onClick}>
                  {a.icon}
                </button>
              ))}
            </div>
            {onMore && (
              <button type="button" className="pskin-bar px-4 text-sm font-semibold" onClick={onMore}>
                More videos <ListVideo className="size-5" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
