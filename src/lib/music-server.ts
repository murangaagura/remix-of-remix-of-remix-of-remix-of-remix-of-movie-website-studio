/**
 * Talks to the owner's music server (`music-server/`), which turns a YouTube video into a real
 * MP4 or MP3 file. Browsers call it directly, so songs never pass through this site's server.
 * Its address is saved by an admin in `app_settings/music_server`.
 */
export const MUSIC_SERVER_KEY = "music_server";

export type MusicFormat = "1080" | "720" | "480" | "360" | "mp3";

export type MusicFile =
  | { status: "waiting" | "working"; progress: number }
  | { status: "ready"; url: string; size: number; heights?: number[] }
  | { status: "error"; code: string; message: string };

export type ReadyFile = Extract<MusicFile, { status: "ready" }>;
export const readyFile = (file: MusicFile | undefined): ReadyFile | null => (file?.status === "ready" ? (file as ReadyFile) : null);

const LABELS: Record<MusicFormat, { label: string; note: string }> = {
  "1080": { label: "MP4 1080p", note: "Full HD video" },
  "720": { label: "MP4 720p", note: "HD video" },
  "480": { label: "MP4 480p", note: "Good on phones" },
  "360": { label: "MP4 360p", note: "Smallest video" },
  mp3: { label: "MP3", note: "Song only, 192 kbps" },
};
const VIDEO_FORMATS = ["1080", "720", "480", "360"] as const;
export const formatInfo = (format: MusicFormat) => LABELS[format];

/** Video sizes to offer; only those the video really has once the server has told us. */
export const videoFormats = (heights: number[] | undefined): MusicFormat[] =>
  heights?.length ? VIDEO_FORMATS.filter((f) => heights.includes(Number(f))) : [...VIDEO_FORMATS];

/** Starts the file, or reports how far it is. Ask again until it is "ready". */
export async function prepareMusic(server: string, id: string, format: MusicFormat, signal?: AbortSignal): Promise<MusicFile> {
  const res = await fetch(`${server}/prepare?id=${encodeURIComponent(id)}&format=${format}`, signal ? { signal } : {});
  return (await res.json()) as MusicFile;
}

/** The same file as an attachment with a readable name. */
export function saveUrl(url: string, name: string) {
  const out = new URL(url);
  out.searchParams.set("save", name);
  return out.toString();
}

const TEST_VIDEO = "jNQXAC9IVRw";

/** Proves an address from this browser: right service, login accepted, one real file delivered. */
export async function checkMusicServer(server: string): Promise<{ ok: boolean; message: string }> {
  let health: { service?: string; login?: boolean };
  try {
    health = await (await fetch(`${server}/health`, { signal: AbortSignal.timeout(60_000) })).json();
  } catch {
    return { ok: false, message: "No music server answered at this address." };
  }
  if (health.service !== "moviemax-music") return { ok: false, message: "This address is not the MOVIE MAX music server." };
  if (!health.login) return { ok: false, message: "The server is running, but the YouTube login has not been added on its page yet." };
  for (let i = 0; i < 60; i++) {
    let file: MusicFile;
    try {
      file = await prepareMusic(server, TEST_VIDEO, "360", AbortSignal.timeout(30_000));
    } catch {
      return { ok: false, message: `The server doesn't accept this website. Add ${window.location.hostname} to ALLOWED_SITES in its settings.` };
    }
    if (file.status === "error") return { ok: false, message: file.message };
    if (file.status === "ready") return { ok: true, message: "Music server works: a real YouTube video arrived." };
    await new Promise((done) => setTimeout(done, 1500));
  }
  return { ok: false, message: "The test video took too long." };
}
