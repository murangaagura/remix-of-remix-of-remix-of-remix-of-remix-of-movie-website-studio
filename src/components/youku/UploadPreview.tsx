import { Link } from "@tanstack/react-router";
import { Play, Volume2, VolumeX } from "lucide-react";
import { useState } from "react";
import { useSubscription } from "@/hooks/useSubscription";
import type { LuoTitle } from "@/lib/luo";

/** Expanded card for our own uploads; plays muted only for accounts that may play. */
export function UploadPreview({ item, to }: { item: LuoTitle; to: "/luo/$id" | "/luganda/$id" | "/teso/$id" }) {
  const { canPlay } = useSubscription();
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(true);
  const art = item.backdrop_url ?? item.poster_url;
  // A series has no single file to preview; it shows its artwork.
  const src = canPlay && item.kind !== "series" && !failed ? item.video_url : null;
  return (
    <>
      <Link to={to} params={{ id: item.id }} aria-hidden tabIndex={-1} className="preview-open" />
      <div className="preview-cover">
        {src ? (
          <video aria-label={`Video preview of ${item.title}`} src={src} autoPlay muted={muted} playsInline loop preload="none" poster={art ?? undefined} onError={() => setFailed(true)} />
        ) : art ? (
          <img src={art} alt="" width={640} height={360} />
        ) : null}
        <div className="preview-shade" />
        {src && (
          <button type="button" className="preview-mute" aria-label={muted ? "Turn sound on" : "Turn sound off"} onClick={() => setMuted((m) => !m)}>
            {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </button>
        )}
      </div>
      <div className="preview-title-wrap">
        <h3 className="preview-title line-clamp-2">{item.title}</h3>
      </div>
      <div className="preview-body">
        <p className="preview-tags">
          {item.year && <span>{item.year}</span>}
          <span>{item.kind === "series" ? "Series" : "Movie"}</span>
          {item.genre && <span>{item.genre}</span>}
        </p>
        <p className="preview-info line-clamp-2">{item.description ?? ""}</p>
        {!canPlay && <p className="preview-reason">Sign in with an active subscription to preview.</p>}
      </div>
      <div className="preview-actions">
        <Link to={to} params={{ id: item.id }} aria-label={`Play ${item.title}`} className="preview-play">
          <Play className="size-5 translate-x-px fill-current" />
        </Link>
        <Link to={to} params={{ id: item.id }} className="preview-pill">
          Play now
        </Link>
      </div>
    </>
  );
}
