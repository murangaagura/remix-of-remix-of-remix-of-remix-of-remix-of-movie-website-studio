/** Plays a music video as a real MP4 from our music server, with our own controls. */
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Download, RotateCw } from "lucide-react";
import { PlayerSkin } from "@/components/player/PlayerSkin";
import { useMusicFile } from "@/hooks/useMusicFile";
import { readyFile, videoFormats, type MusicFormat } from "@/lib/music-server";
import type { YtVideo } from "@/lib/yt-music-rules";

type Props = {
  video: YtVideo;
  server: string | null;
  onPrev?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
  onMore?: (() => void) | undefined;
  onDownload: () => void;
};

/** YouTube's own player: used only until the music server is connected, or when it can't get a video. */
function YouTubeFrame({ video }: { video: YtVideo }) {
  return (
    <iframe
      src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0&playsinline=1`}
      title={video.title}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      allowFullScreen
      className="aspect-video w-full bg-card"
    />
  );
}

/** Give it a `key` of the video id, so every song starts fresh. */
export function MusicVideoPlayer({ video, server, onPrev, onNext, onMore, onDownload }: Props) {
  const el = useRef<HTMLVideoElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [format, setFormat] = useState<MusicFormat>("720");
  const [src, setSrc] = useState("");
  const [youtube, setYoutube] = useState(false);
  const [broken, setBroken] = useState(false);
  const resume = useRef({ at: 0, tries: 0 });
  const file = useMusicFile(server, video.id, format);
  const state = file.data;
  const ready = readyFile(state);

  // The old picture keeps playing until the newly chosen size has arrived.
  useEffect(() => {
    if (!ready?.url) return;
    resume.current.at = el.current?.currentTime || resume.current.at;
    setBroken(false);
    setSrc(ready.url);
  }, [ready?.url]);

  if (!server || youtube) return <YouTubeFrame video={video} />;

  const failed = file.isError || state?.status === "error" || broken;
  const again = () => {
    setBroken(false);
    resume.current.tries = 0;
    void file.refetch();
  };
  /** The server clears old files; asking again brings the song back at the same moment. */
  const onError = () => {
    if (!src) return;
    resume.current.at = el.current?.currentTime || resume.current.at;
    if (resume.current.tries++ >= 2) return setBroken(true);
    void file.refetch();
  };
  const progress = state?.status === "working" ? state.progress : 0;

  return (
    <div ref={frame} className="relative aspect-video w-full overflow-hidden bg-black">
      <video
        ref={el}
        {...(src ? { src } : {})}
        poster={video.thumbnail}
        autoPlay
        playsInline
        aria-label={video.title}
        className="size-full"
        onLoadedMetadata={(e) => { if (resume.current.at) e.currentTarget.currentTime = resume.current.at; }}
        onPlaying={() => { resume.current.tries = 0; }}
        onError={onError}
      />
      {src && !failed && (
        <PlayerSkin
          video={el}
          frame={frame}
          title={video.title}
          subtitle={video.artist}
          onPrev={onPrev}
          onNext={onNext}
          onMore={onMore}
          quality={{
            items: videoFormats(ready?.heights).map((f) => ({ key: f, label: `${f}p` })),
            active: format,
            onPick: (key) => setFormat(key as MusicFormat),
          }}
          actions={[{ key: "download", label: "Download", icon: <Download className="size-5" />, onClick: onDownload }]}
        />
      )}
      {!src && !failed && (
        <div className="absolute inset-0 grid place-items-center bg-background/70" role="status">
          <div className="w-52 text-center">
            <p className="text-sm font-semibold">Getting the video{progress ? ` · ${progress}%` : "…"}</p>
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-foreground/20">
              <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${Math.max(4, progress)}%` }} />
            </div>
          </div>
        </div>
      )}
      {failed && (
        <div className="absolute inset-0 grid place-items-center bg-background/90 px-6 text-center" role="alert">
          <div className="max-w-sm">
            <AlertTriangle className="mx-auto size-7 text-destructive" />
            <p className="mt-3 text-sm font-semibold">This video can't be played in our player right now</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={again} className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
                <RotateCw className="size-4" /> Try again
              </button>
              <button type="button" onClick={() => setYoutube(true)} className="rounded-full bg-foreground/10 px-4 py-2 text-sm font-semibold hover:bg-foreground/20">
                Play from YouTube
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
