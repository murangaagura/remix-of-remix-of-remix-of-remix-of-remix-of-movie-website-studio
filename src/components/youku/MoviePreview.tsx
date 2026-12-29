import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Play, Star, Volume2, VolumeX } from "lucide-react";
import { useState } from "react";
import { useSubscription } from "@/hooks/useSubscription";
import { sourcesAny, titleAny } from "@/lib/catalog-client";
import { catalogMediaUrl } from "@/lib/download";
import { getDetailPath, type CatalogItem } from "@/lib/moviebox";
import { watchSlug } from "@/lib/watch-links";

/** Uses the same account playback permission and full-file relay as the watch page. */
export function MoviePreview({ item }: { item: CatalogItem }) {
  const { canPlay } = useSubscription();
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(true);
  const details = useQuery({ queryKey: ["hover-title", item.id], queryFn: () => titleAny(item.id), staleTime: 300_000 });
  const season = details.data?.seasons[0]?.season ?? 0;
  const episode = season ? 1 : 0;
  const sources = useQuery({
    queryKey: ["sources", item.id, season, episode],
    queryFn: () => sourcesAny(item.id, season, episode),
    staleTime: 30_000,
    enabled: !item.trailer && canPlay && !!details.data && !item.appointmentDate,
  });
  const source = sources.data?.filter((s) => !s.promo).sort((a, b) => Math.abs(a.resolution - 480) - Math.abs(b.resolution - 480))[0];
  // The trailer starts by itself for every visitor; the full file stays for accounts that may play.
  const src = failed ? null : item.trailer ? item.trailer : canPlay && source ? catalogMediaUrl(item.id, season, episode, source.id, source.resolution, undefined, getDetailPath(item.id), source.url) : null;
  const art = item.backdrop ?? item.poster;
  return (
    <>
      <Link to="/watch/$id" params={{ id: watchSlug(item) }} aria-hidden tabIndex={-1} className="preview-open" />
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
          {item.rating && (
            <span className="inline-flex items-center gap-1 text-vip">
              <Star className="size-3.5 fill-current" />
              {item.rating}
            </span>
          )}
          {item.year && <span>{item.year}</span>}
          <span>{item.type === "series" ? "Series" : "Movie"}</span>
          {item.genre && <span>{item.genre}</span>}
        </p>
        <p className="preview-info line-clamp-2">{details.data?.description ?? ""}</p>
        {!canPlay && !item.trailer && <p className="preview-reason">Sign in with an active subscription to preview.</p>}
      </div>
      <div className="preview-actions">
        <Link to="/watch/$id" params={{ id: watchSlug(item) }} aria-label={`Play ${item.title}`} className="preview-play">
          <Play className="size-5 translate-x-px fill-current" />
        </Link>
        <Link to="/watch/$id" params={{ id: watchSlug(item) }} className="preview-pill">
          Play now
        </Link>
      </div>
    </>
  );
}
