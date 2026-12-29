import { useEffect, useState } from "react";
import { HomeHero, type HeroCard } from "@/components/youku/HomeHero";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Flame, Music2, Play, Search, Sparkles, Upload, X } from "lucide-react";
import { Sidebar } from "@/components/youku/Sidebar";
import { TopBar } from "@/components/youku/TopBar";
import { MobileNav } from "@/components/youku/MobileNav";
import { AuthModal } from "@/components/auth/AuthModal";
import { ArtistOnboard } from "@/components/music/ArtistOnboard";
import { UploadSong } from "@/components/music/UploadSong";
import { MusicPlayer } from "@/components/music/MusicPlayer";
import { TrackCover } from "@/components/music/TrackCover";
import { TopArtistsRow, VideoCard, VideoModal, VideoRow } from "@/components/music/UgVideo";
import { useAuth } from "@/hooks/useAuth";
import { activeHeroSlides, getArtist, kindOf, listArtists, listPublicTracks, trackCover, type Track } from "@/lib/music";
import { listOpenUgandanTracks } from "@/lib/open-music";
import { isOpenTrack, mergeMusic } from "@/lib/open-music-rules";
import { getUgMusic } from "@/lib/ug-music.functions";
import { TOP_ARTISTS } from "@/lib/ug-music-rules";
import { getUgVideos, searchYtMusic } from "@/lib/yt-music.functions";
import type { YtVideo } from "@/lib/yt-music-rules";

export const Route = createFileRoute("/music")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const q = search["q"];
    return typeof q === "string" && q.trim() ? { q: q.trim().slice(0, 100) } : {};
  },
  head: () => ({
    meta: [
      { title: "Music — Listen and Download Songs | MOVIE MAX" },
      { name: "description", content: "Listen to and download new songs from Ugandan and African artists, and upload your own music on MOVIE MAX." },
      { property: "og:title", content: "Music — Listen and Download Songs | MOVIE MAX" },
      { property: "og:description", content: "Listen to and download new songs from African artists, and upload your own music." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MusicPage,
});

/** "Artist - Song (Official Video)" -> "Song". */
const songName = (title: string) => {
  const song = (title.split(/\s[-–—]\s/)[1] ?? title).replace(/[([|].*$/, "").trim();
  return song || title;
};

/** Wide YouTube artwork, falling back to the standard picture when a video has none. */
function WideThumb({ id }: { id: string }) {
  const [src, setSrc] = useState(`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`);
  return (
    <img
      src={src}
      alt=""
      className="absolute inset-0 size-full object-cover"
      onLoad={(e) => { if (e.currentTarget.naturalWidth < 200) setSrc(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`); }}
      onError={() => setSrc(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`)}
    />
  );
}

function MusicPage() {
  const { user } = useAuth();
  const { q } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [typed, setTyped] = useState(q ?? "");
  useEffect(() => setTyped(q ?? ""), [q]);
  const found = useQuery({ queryKey: ["music-search", q], enabled: !!q, queryFn: () => searchYtMusic({ data: { q: q! } }), staleTime: 10 * 60_000 });
  const qc = useQueryClient();
  const [authOpen, setAuthOpen] = useState(false);
  const [onboard, setOnboard] = useState(false);
  const [upload, setUpload] = useState(false);
  const [playing, setPlaying] = useState<Track | null>(null);
  const tracks = useQuery({ queryKey: ["music-tracks"], queryFn: listPublicTracks });
  const ugMusic = useQuery({
    queryKey: ["music-ugmuziki"],
    queryFn: () => getUgMusic(),
    staleTime: 30 * 60_000,
    retry: 2,
  });
  const openTracks = useQuery({
    queryKey: ["music-open-ugandan"],
    queryFn: listOpenUgandanTracks,
    staleTime: 30 * 60_000,
    retry: 1,
  });
  const ugVideos = useQuery({ queryKey: ["music-ug-videos"], queryFn: () => getUgVideos(), staleTime: 30 * 60_000, retry: 2 });
  const [video, setVideo] = useState<YtVideo | null>(null);
  const heroSlides = useQuery({ queryKey: ["music-hero-active"], queryFn: activeHeroSlides, refetchInterval: 60_000 });
  const artist = useQuery({ queryKey: ["artist", user?.id], enabled: !!user, queryFn: () => getArtist(user!.id) });
  const artists = useQuery({ queryKey: ["music-artists"], queryFn: listArtists, staleTime: 60_000 });
  const avatarById = new Map((artists.data ?? []).map((a) => [a.id, a.avatar_url]));

  const startUpload = () => {
    if (!user) return setAuthOpen(true);
    if (artist.data?.status === "active") return setUpload(true);
    setOnboard(true);
  };

  const playSong = (t: Track) => {
    setVideo(null);
    setPlaying(t);
  };
  const playVideo = (v: YtVideo) => {
    setPlaying(null);
    setVideo(v);
  };

  const uploads = tracks.data ?? [];
  const ugSongs = (ugMusic.data?.songs ?? []) as Track[];
  const newSongs = (ugMusic.data?.latest ?? []) as Track[];
  // Uploads first, then top Ugandan artists (newest first), then lesser-known open songs.
  const list: Track[] = [...mergeMusic<Track>(uploads, []), ...ugSongs, ...((openTracks.data ?? []) as Track[])];
  const loadingAny = tracks.isLoading || ugMusic.isLoading || openTracks.isLoading;
  const byId = new Map(uploads.map((t) => [t.id, t]));
  // Hero, same as the home page: paid and admin slides, new uploads, then what is trending.
  const slides: HeroCard[] = [
    ...(heroSlides.data ?? []).flatMap((slide): HeroCard[] => {
      const track = slide.track_id ? byId.get(slide.track_id) : undefined;
      const image = slide.image_url || (track ? trackCover(track) : "");
      if (!image || (!track && !slide.link)) return [];
      return [{ id: `paid-${slide.id}`, title: slide.title, image, href: slide.link ?? "#", onSelect: track ? () => playSong(track) : undefined, promo: true, meta: slide.stage_name ?? "" }];
    }),
    ...uploads.filter((t) => t.cover_url).slice(0, 3).map((t): HeroCard => ({ id: `up-${t.id}`, title: t.title, image: trackCover(t), href: "#", onSelect: () => playSong(t), promo: false, meta: `${t.stage_name} · New release` })),
    ...(ugVideos.data?.trending ?? []).slice(0, 8).map((v): HeroCard => ({ id: `yt-${v.id}`, title: songName(v.title), image: v.thumbnail, picture: <WideThumb id={v.id} />, href: "#", onSelect: () => playVideo(v), promo: false, meta: `${v.artist} · ${v.title}` })),
  ];

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <div className="lg:pl-[var(--sidebar-w)]">
        <div className="relative h-[56px] lg:h-[76px]"><TopBar /></div>
        <main className="px-3 pb-40 sm:px-4 lg:px-8 lg:pb-32">
          <div className="mt-3">
            {slides.length > 0 ? <HomeHero slides={slides} /> : <div className="h-[200px] animate-pulse rounded-2xl bg-muted sm:h-[250px] xl:h-[300px]" />}
          </div>

          <form
            role="search"
            onSubmit={(e) => { e.preventDefault(); const next = typed.trim(); void navigate({ to: ".", search: next ? { q: next } : {} }); }}
            className="mt-5 flex h-12 items-center gap-2 rounded-full bg-card pl-4 pr-1.5 ring-1 ring-border focus-within:ring-primary"
          >
            <Search className="size-5 shrink-0 text-muted-foreground" />
            <input
              aria-label="Search songs and artists"
              placeholder="Search any song or artist"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className="h-full min-w-0 flex-1 bg-transparent text-sm outline-hidden placeholder:text-muted-foreground"
            />
            {q && (
              <button type="button" aria-label="Clear search" onClick={() => void navigate({ to: ".", search: {} })} className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted">
                <X className="size-4" />
              </button>
            )}
            <button type="submit" className="h-9 shrink-0 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground">Search</button>
          </form>

          {q && (
            <section className="mt-6" aria-live="polite">
              <h2 className="mb-3 text-lg font-black sm:text-xl">Results for “{q}”</h2>
              {found.isLoading ? (
                <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
                  {Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-video animate-pulse rounded-xl bg-muted" />)}
                </div>
              ) : found.data?.error || found.isError ? (
                <p className="rounded-2xl bg-card py-10 text-center text-sm text-muted-foreground ring-1 ring-border">{found.data?.error ?? "YouTube search didn't answer. Please try again."}</p>
              ) : (found.data?.videos.length ?? 0) === 0 ? (
                <p className="rounded-2xl bg-card py-10 text-center text-sm text-muted-foreground ring-1 ring-border">No songs found for “{q}”.</p>
              ) : (
                <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
                  {found.data!.videos.map((v) => <VideoCard key={v.id} video={v} onPlay={playVideo} />)}
                </div>
              )}
            </section>
          )}

          <TopArtistsRow />

          <VideoRow title="Trending in Uganda right now" icon={<Flame className="size-5 text-primary" />} videos={ugVideos.data?.trending ?? []} loading={ugVideos.isLoading} ranked onPlay={playVideo} />

          <VideoRow title="New this month" icon={<Sparkles className="size-5 text-primary" />} videos={ugVideos.data?.fresh ?? []} loading={ugVideos.isLoading} onPlay={playVideo} />

          <TrendingRow title="New songs to download" tracks={newSongs} loading={ugMusic.isLoading} onPlay={playSong} />

          <div className="mb-3 mt-8 flex items-center justify-between gap-3">
            <h1 className="text-xl font-black sm:text-2xl">All music</h1>
            <button onClick={startUpload} className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">
              <Upload className="size-4" /> Upload your music
            </button>
          </div>

          {list.length === 0 && loadingAny ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
              {Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-video animate-pulse rounded-xl bg-muted" />)}
            </div>
          ) : list.length === 0 ? (
            <div className="rounded-2xl bg-card py-16 text-center ring-1 ring-border">
              <Music2 className="mx-auto mb-3 size-10 text-muted-foreground" />
              <p className="text-muted-foreground">No songs yet. Be the first artist to upload.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
              {list.map((t) => {
                const open = isOpenTrack(t);
                const top = open ? TOP_ARTISTS.find((a) => a.match.test(t.stage_name ?? "")) : undefined;
                const avatar = top ? top.avatar : open ? t.artist_avatar : avatarById.get(t.artist_id);
                const initial = (t.stage_name ?? "").charAt(0).toUpperCase();
                const avatarInner = avatar ? <img src={avatar} alt={t.stage_name} loading="lazy" className="size-full bg-muted object-cover" /> : initial;
                const avatarClass = "grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-primary text-xs font-black text-primary-foreground";
                return (
                <div key={t.id} className="group min-w-0">
                  <button onClick={() => playSong(t)} className="block w-full text-left">
                    <div className="relative aspect-video overflow-hidden rounded-xl bg-muted">
                      <TrackCover track={t} alt={t.title} className="size-full transition-transform duration-300 group-hover:scale-105" />
                      <span className="absolute left-1.5 top-1.5 rounded-md bg-background/85 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide">
                        {kindOf(t)}
                      </span>
                      <span className="absolute inset-0 grid place-items-center bg-background/0 opacity-0 transition group-hover:bg-background/30 group-hover:opacity-100">
                        <span className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground"><Play className="size-5 fill-current" /></span>
                      </span>
                    </div>
                  </button>
                  <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-2">
                    {top ? (
                      <Link to="/music-artist/$slug" params={{ slug: top.slug }} className={avatarClass}>{avatarInner}</Link>
                    ) : open ? (
                      <span className={avatarClass}>{avatarInner}</span>
                    ) : (
                      <Link to="/artist/$id" params={{ id: t.artist_id }} className={avatarClass}>{avatarInner}</Link>
                    )}
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-sm font-semibold leading-snug">{t.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {top ? (
                          <Link to="/music-artist/$slug" params={{ slug: top.slug }} className="hover:underline">{t.stage_name}</Link>
                        ) : open ? (
                          <span>{t.stage_name}</span>
                        ) : (
                          <Link to="/artist/$id" params={{ id: t.artist_id }} className="hover:underline">{t.stage_name}</Link>
                        )}
                        {t.genre ? ` · ${t.genre}` : ""}
                      </p>
                    </div>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </main>
      </div>
      {playing && <MusicPlayer track={playing} userId={user?.id} onClose={() => setPlaying(null)} />}
      <VideoModal video={video} onClose={() => setVideo(null)} />
      <MobileNav />
      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
      {user && (
        <ArtistOnboard open={onboard} onOpenChange={setOnboard} userId={user.id} email={user.email}
          onDone={() => { void qc.invalidateQueries({ queryKey: ["artist", user.id] }); setUpload(true); }} />
      )}
      {artist.data && <UploadSong open={upload} onOpenChange={setUpload} artist={artist.data} />}
    </div>
  );
}

/** A sideways row of the newest full songs (play or download). */
function TrendingRow({ title, tracks, loading, onPlay }: { title: string; tracks: Track[]; loading: boolean; onPlay: (t: Track) => void }) {
  if (!loading && tracks.length === 0) return null;
  return (
    <section className="mt-8">
      <div className="mb-3 flex items-center gap-2">
        <Download className="size-5 text-primary" />
        <h2 className="text-lg font-black sm:text-xl">{title}</h2>
      </div>
      <div className="-mx-3 flex gap-3 overflow-x-auto px-3 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {loading
          ? Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-square w-36 shrink-0 animate-pulse rounded-2xl bg-muted sm:w-44" />)
          : tracks.slice(0, 40).map((t) => (
              <button key={t.id} onClick={() => onPlay(t)} className="group w-36 shrink-0 text-left sm:w-44">
                <div className="relative aspect-square overflow-hidden rounded-2xl bg-muted">
                  <TrackCover track={t} alt={t.title} className="size-full transition-transform duration-300 group-hover:scale-105" />
                  <span className="absolute inset-0 grid place-items-center bg-background/0 opacity-0 transition group-hover:bg-background/30 group-hover:opacity-100">
                    <span className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground"><Play className="size-5 fill-current" /></span>
                  </span>
                </div>
                <p className="mt-2 line-clamp-1 text-sm font-semibold">{t.title}</p>
                <p className="line-clamp-1 text-xs text-muted-foreground">{t.stage_name}</p>
              </button>
            ))}
      </div>
    </section>
  );
}
