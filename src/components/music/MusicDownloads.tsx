import { useEffect, useRef, useState } from "react";
import { Download, Film, Loader2, Music2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useMusicFile } from "@/hooks/useMusicFile";
import { formatInfo, readyFile, saveUrl, videoFormats, type MusicFormat } from "@/lib/music-server";
import { nativeDownload } from "@/lib/native-app";
import type { YtVideo } from "@/lib/yt-music-rules";

/** Hands the finished file to the browser's (or the phone app's) own download manager. */
function save(url: string, name: string, format: MusicFormat) {
  const href = saveUrl(url, name);
  if (nativeDownload(href, `${name}.${format === "mp3" ? "mp3" : "mp4"}`)) return;
  const a = document.createElement("a");
  a.href = href;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** MP4 sizes and MP3 for one music video. */
export function MusicDownloads({ video, server, open, onOpenChange }: { video: YtVideo; server: string | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  // The playing file already knows which sizes this video really has.
  const playing = useMusicFile(open ? server : null, video.id, "720");
  const heights = readyFile(playing.data)?.heights;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogTitle className="pr-6 text-lg">Download</DialogTitle>
        <DialogDescription className="line-clamp-2">{video.title}</DialogDescription>
        {server ? (
          <ul className="divide-y divide-border">
            {[...videoFormats(heights), "mp3" as const].map((f) => <Row key={f} video={video} server={server} format={f} />)}
          </ul>
        ) : (
          <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">MP4 and MP3 downloads are not switched on yet. Please check back soon.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Row({ video, server, format }: { video: YtVideo; server: string; format: MusicFormat }) {
  const [wanted, setWanted] = useState(false);
  const file = useMusicFile(server, video.id, wanted ? format : null);
  const { label, note } = formatInfo(format);
  const saved = useRef(false);
  const state = file.data;
  const ready = readyFile(state);
  const url = ready?.url ?? "";
  const error = file.isError ? "The music server didn't answer." : state?.status === "error" ? state.message : "";
  const busy = wanted && !url && !error;

  useEffect(() => {
    if (!wanted || !url || saved.current) return;
    saved.current = true;
    save(url, video.title, format);
  }, [wanted, url, video.title, format]);

  const start = () => {
    if (url) return save(url, video.title, format);
    if (wanted) return void file.refetch();
    setWanted(true);
  };
  const size = ready ? ` · ${(ready.size / 1024 ** 2).toFixed(1)} MB` : "";

  return (
    <li className="flex items-center gap-3 py-3">
      {format === "mp3" ? <Music2 className="size-5 shrink-0 text-primary" /> : <Film className="size-5 shrink-0 text-primary" />}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{label}</p>
        <p className={`text-xs ${error ? "text-destructive" : "text-muted-foreground"}`} aria-live="polite">
          {error || (busy ? `Preparing ${state?.status === "working" ? state.progress : 0}%` : url ? `Download started${size}` : note)}
        </p>
      </div>
      <button
        type="button"
        onClick={start}
        disabled={busy}
        aria-label={`Download ${label}`}
        className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-60"
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
      </button>
    </li>
  );
}
