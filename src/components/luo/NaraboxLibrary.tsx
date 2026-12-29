import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getNaraboxCatalog, getNaraboxFirst, getNaraboxShowAvailability } from "@/lib/narabox.functions";
import { compactMovieGrid, mixNewestFirst, naraboxToMixed, type MixedTitle, type NaraboxCard } from "@/lib/narabox";
import { listAllEpisodes, listLuoTitles } from "@/lib/luo";
import { matchesVj, vjInfo, vjKey } from "@/lib/vj";
import { HERO_GRID, HomeHero, type HeroCard } from "@/components/youku/HomeHero";
import { VjRail } from "@/components/youku/VjRail";
import { PosterFrame, PosterText } from "@/components/youku/PosterCard";

type KindFilter = "all" | "movie" | "series";
type NaraboxLists = { movies: NaraboxCard[]; shows: NaraboxCard[] };
const SAVED_KEY = "mmx-narabox-newest";

/** Luganda uploads and Narabox movies/series in one newest-first grid. */
export function NaraboxLibrary({ vj = "" }: { vj?: string }) {
  const [kind, setKind] = useState<KindFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedVj, setVj] = useState(vjKey(vj));
  const [genre, setGenre] = useState("");

  const fetchCatalog = useServerFn(getNaraboxCatalog);
  const fetchAvailability = useServerFn(getNaraboxShowAvailability);
  const catalog = useQuery({ queryKey: ["narabox-catalog"], queryFn: () => fetchCatalog(), staleTime: 5 * 60_000, retry: 2 });
  // The full list takes Narabox many seconds, so the newest titles are asked for separately
  // and the last list this device saw is shown at once while both load.
  const fetchFirst = useServerFn(getNaraboxFirst);
  const first = useQuery({ queryKey: ["narabox-first"], queryFn: () => fetchFirst(), staleTime: 2 * 60_000, retry: 1 });
  const [saved, setSaved] = useState<NaraboxLists | null>(null);
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "null") as NaraboxLists | null;
      if (raw && Array.isArray(raw.movies) && Array.isArray(raw.shows)) setSaved(raw);
    } catch { /* no saved copy */ }
  }, []);
  const live = catalog.data ?? first.data;
  useEffect(() => {
    if (!live) return;
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify({ movies: live.movies.slice(0, 150), shows: live.shows.slice(0, 40) }));
    } catch { /* storage full or blocked */ }
  }, [live]);
  const lists = live ?? saved;
  const showIds = (lists?.shows ?? []).map((s) => s.id);
  const chunks = Array.from({ length: Math.ceil(showIds.length / 30) }, (_, i) => showIds.slice(i * 30, i * 30 + 30));
  const availability = useQueries({
    queries: chunks.map((ids) => ({
      queryKey: ["narabox-availability", ids.join(",")],
      queryFn: () => fetchAvailability({ data: { ids } }),
      staleTime: 10 * 60_000,
    })),
  });
  const playableEpisodes: Record<number, number> = Object.assign({}, ...availability.map((a) => a.data ?? {}));
  const uploads = useQuery({ queryKey: ["luo-titles", "luganda"], queryFn: () => listLuoTitles("luganda"), staleTime: 30_000 });
  const episodes = useQuery({ queryKey: ["luo-all-episodes"], queryFn: listAllEpisodes, staleTime: 60_000 });

  const lastEp = new Map<string, number>();
  for (const e of episodes.data ?? []) {
    const at = Date.parse(e.created_at) || 0;
    if (at > (lastEp.get(e.title_id) ?? 0)) lastEp.set(e.title_id, at);
  }
  const uploaded: MixedTitle[] = (uploads.data ?? []).map((t) => ({
    key: `up-${t.id}`, source: "upload", id: t.id, kind: t.kind === "series" ? "series" : "movie",
    title: t.title, poster: t.poster_url, vj: t.vj, genre: t.genre ? [t.genre] : [],
    year: t.year ? String(t.year) : null, at: Math.max(Date.parse(t.created_at) || 0, lastEp.get(t.id) ?? 0),
  }));
  const all = mixNewestFirst(
    uploaded,
    (lists?.movies ?? []).map((i) => naraboxToMixed(i, "movies")),
    (lists?.shows ?? []).filter((s) => playableEpisodes[s.id] !== 0).map((i) => naraboxToMixed(i, "tv-shows")),
  );
  const q = search.toLowerCase().trim();
  const items = all.filter(
    (t) => (kind === "all" || t.kind === kind) && matchesVj(t.vj, selectedVj) &&
      (!genre || t.genre.some((g) => g.toLowerCase().trim() === genre)) && t.title.toLowerCase().includes(q),
  );
    // One pill per genre, whatever the spelling on the posters ("Action" / "ACTION").
  const genreNames = [...new Map(all.flatMap((t) => t.genre).map((g) => [g.toLowerCase().trim(), g])).values()]
    .sort((a, b) => a.localeCompare(b));

  const slides: HeroCard[] = all.filter((t) => t.poster && vjKey(t.vj)).slice(0, 8).map((t) => ({
    id: t.key,
    title: t.title,
    image: t.poster,
    href: t.source === "upload" ? `/luganda/${t.id}` : `/luganda/vj/${t.naraboxKind}/${t.id}`,
    vj: t.vj,
    promo: false,
    meta: [t.year, t.genre[0]].filter(Boolean).join(" · "),
  }));

  const pending = !lists && (catalog.isPending || first.isPending);
  const failed = !lists && catalog.isError;
  // Render in steps so thousands of posters never freeze the page.
  const [shown, setShown] = useState(120);
  useEffect(() => {
    if (shown >= items.length) return;
    const t = setTimeout(() => setShown((n) => n + 240), 400);
    return () => clearTimeout(t);
  }, [shown, items.length]);

  return (
    <section className="mt-6 space-y-5">
      {slides.length ? <HomeHero slides={slides} /> : <div className={HERO_GRID}><div className="animate-pulse rounded-2xl bg-muted/40" /></div>}
      <VjRail language="luganda" />

      <div className="space-y-2">
        <h2 className="text-base font-semibold text-foreground sm:text-lg">Genre</h2>
        <div className="scrollbar-none flex gap-1 overflow-x-auto whitespace-nowrap pb-1">
          <GenrePill label="All" active={genre === ""} onPick={() => setGenre("")} />
          {genreNames.map((g) => {
            const key = g.toLowerCase().trim();
            return <GenrePill key={key} label={g} active={genre === key} onPick={() => setGenre(genre === key ? "" : key)} />;
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-foreground">Luganda movies & series</h1>
        <div className="flex gap-1" role="group" aria-label="Title type">
          {(["all", "movie", "series"] as const).map((k) => (
            <Button key={k} variant={kind === k ? "default" : "ghost"} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === "all" ? "All" : k === "movie" ? "Movies" : "Series"}
            </Button>
          ))}
        </div>
      </div>
      <Input aria-label="Search Luganda titles" placeholder="Search titles" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />

      {pending && (
        <div className={compactMovieGrid}>
          {Array.from({ length: 18 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-md bg-muted" />)}
        </div>
      )}
      {failed && !uploaded.length && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <p>The Luganda catalog could not load.</p>
          <Button variant="outline" onClick={() => void catalog.refetch()}>Retry</Button>
        </div>
      )}

      <div className={compactMovieGrid}>
        {items.slice(0, shown).map((item, idx) => <Poster key={item.key} item={item} first={idx === 0} />)}
      </div>
      {!pending && !items.length && !failed && <p className="text-sm text-muted-foreground">No matching titles in the loaded results.</p>}
    </section>
  );
}


function GenrePill({ label, active, onPick }: { label: string; active: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={active}
      className={`shrink-0 rounded-full px-2.5 py-0.5 text-sm transition ${active ? "bg-foreground font-semibold text-background" : "text-foreground/80 hover:text-foreground"}`}
    >
      {label}
    </button>
  );
}

function Poster({ item, first }: { item: MixedTitle; first: boolean }) {
  const tag = vjInfo(item.vj);
  const body = (
    <>
      <PosterFrame
        src={item.poster}
        alt={item.title}
        eager={false}
        corner={tag ? { label: tag.name, className: `bg-gradient-to-r ${tag.gradient}` } : null}
        info={[item.kind === "series" ? "Series" : "Movie", item.year].filter(Boolean).join(" · ")}
      />
      <PosterText title={item.title} sub={item.genre.join(", ")} />
    </>
  );
  const tour = first ? { "data-tour": "first-poster" } : {};
  return item.source === "upload" ? (
    <Link to="/luganda/$id" params={{ id: item.id }} aria-label={item.title} className="group block min-w-0" {...tour}>{body}</Link>
  ) : (
    <Link to="/luganda/vj/$kind/$id" params={{ kind: item.naraboxKind ?? "movies", id: item.id }} aria-label={item.title} className="group block min-w-0" {...tour}>{body}</Link>
  );
}

function titleLink(item: MixedTitle) {
  return item.source === "upload"
    ? ({ to: "/luganda/$id", params: { id: item.id } } as const)
    : ({ to: "/luganda/vj/$kind/$id", params: { kind: item.naraboxKind ?? "movies", id: item.id } } as const);
}

