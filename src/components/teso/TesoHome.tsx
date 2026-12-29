import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HERO_GRID, HomeHero, type HeroCard } from "@/components/youku/HomeHero";
import { VjRail } from "@/components/youku/VjRail";
import { teso, tesoGenres, tesoYear, type TesoTitle, type TesoVj } from "@/lib/teso-api";
import { TesoCard, TesoImg, TesoRow } from "./TesoPoster";

type Home = { featured: TesoTitle[]; latest: TesoTitle[]; trending: TesoTitle[]; series: TesoTitle[]; vjs: TesoVj[] };
const LIMIT = 30;

export function TesoHome({ vj = "" }: { vj?: string }) {
  const [home, setHome] = useState<Home | null>(null);
  const [err, setErr] = useState("");
  const [tries, setTries] = useState(0);
  const [items, setItems] = useState<TesoTitle[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(Infinity);
  const [loading, setLoading] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const quiet = useRef(0);

  useEffect(() => {
    setErr("");
    let off = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const list = <T,>(params: Parameters<typeof teso>[0]) => teso<T[]>(params).then((r) => r.data).catch(() => null);
    void Promise.all([
      list<TesoTitle>({ action: "featured" }),
      list<TesoTitle>({ action: "latest" }),
      list<TesoTitle>({ action: "trending" }),
      list<TesoTitle>({ action: "list", type: "series", limit: 18 }),
      list<TesoVj>({ action: "vjs" }),
    ]).then(([f, l, t, s, v]) => {
      if (off) return;
      // One missing row must not hide the whole page; only a total failure shows the retry card.
      if (!f && !l && !t && !s && !v) {
        // Teso sometimes shuts the door for a few seconds: keep trying quietly before asking the visitor.
        if (quiet.current >= 4) return setErr("We couldn't reach Teso Movies");
        quiet.current++;
        timer = setTimeout(() => setTries((n) => n + 1), 3000 * quiet.current);
        return;
      }
      quiet.current = 0;
      setHome({ featured: (f?.length ? f : (l ?? t ?? [])).slice(0, 5), latest: l ?? [], trending: t ?? [], series: s ?? [], vjs: (v ?? []).filter((x) => x.movie_count > 0) });
    });
    return () => { off = true; clearTimeout(timer); };
  }, [tries]);

  // Reset the endless list when the VJ changes.
  useEffect(() => {
    setItems([]); setPage(0); setTotal(Infinity);
  }, [vj]);

  const loadMore = () => {
    if (loading || page * LIMIT >= total) return;
    setLoading(true);
    const next = page + 1;
    teso<TesoTitle[]>({ action: "list", vj_id: vj, page: next, limit: LIMIT })
      .then((r) => {
        setItems((prev) => [...prev, ...r.data.filter((m) => !prev.some((p) => p.id === m.id))]);
        setTotal(r.total ?? 0);
        setPage(next);
      })
      .catch(() => setTotal(0))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && loadMore(), { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  });

  if (err)
    return (
      <div className="mt-8 rounded-2xl bg-card p-8 text-center ring-1 ring-border">
        <p className="font-bold text-foreground">We couldn't reach Teso Movies</p>
        <Button className="mt-4" onClick={() => { quiet.current = 0; setTries((n) => n + 1); }}>Try again</Button>
      </div>
    );

  const slides: HeroCard[] = (home?.featured ?? []).map((f) => ({
    id: f.id,
    title: f.title.trim(),
    image: f.poster_url,
    picture: <TesoImg src={f.poster_url} alt="" eager className="absolute inset-0 size-full object-cover" />,
    href: `/teso/t/${f.id}`,
    vj: f.vj_name,
    promo: false,
    meta: [tesoYear(f), tesoGenres(f)[0]].filter(Boolean).join(" · "),
  }));
  const vjName = home?.vjs.find((v) => v.id === vj)?.name;

  return (
    <div>
      <div className="mt-4">
        {slides.length ? <HomeHero slides={slides} /> : <div className={HERO_GRID}><div className="animate-pulse rounded-2xl bg-muted/40" /></div>}
      </div>
      <div className="mt-4">
        <VjRail language="teso" />
      </div>

      {home && !vj && (
        <>
          <TesoRow title="Trending in Teso" items={home.trending} />
          <TesoRow title="Just added" items={home.latest} />
          <TesoRow title="Teso TV series" items={home.series} />
        </>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-bold text-foreground">{vjName ? `${vjName} movies & series` : "More Teso movies & series"}</h2>
        <div className="poster-grid">
          {items.map((m) => <TesoCard key={m.id} item={m} block />)}
          {loading && !items.length && Array.from({ length: 12 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-md bg-muted" />)}
        </div>
        <div ref={sentinel} className="grid h-16 place-items-center">
          {loading && items.length > 0 && <Loader2 className="size-6 animate-spin text-brand" />}
          {!loading && total === 0 && !items.length && <p className="text-sm text-muted-foreground">No titles found.</p>}
        </div>
      </section>
    </div>
  );
}
