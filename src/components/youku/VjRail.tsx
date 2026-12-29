import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import allArt from "@/assets/category-all.webp";
import { listLuoTitles, type LuoLanguage, type LuoTitle } from "@/lib/luo";
import { availableVjs, matchesVj } from "@/lib/vj";

type Tile = {
  label: string;
  to: "/luo" | "/luganda";
  language: LuoLanguage;
  /** Canonical VJ key ("" for a whole library). */
  vjKey: string;
};

const LIBRARIES: Tile[] = [
  { label: "Luo Movies", to: "/luo", language: "luo", vjKey: "" },
  { label: "Luganda Movies", to: "/luganda", language: "luganda", vjKey: "" },
];

/** The funnel icon on MovieBox's "All" tile. */
const FILTER_ICON =
  "M4 3.25C3.72104 3.25 3.46513 3.40482 3.33567 3.65192C3.2062 3.89902 3.22457 4.19755 3.38336 4.42691L7.75 10.7343V18C7.75 18.3067 7.93672 18.5825 8.22146 18.6964L13.2215 20.6964C13.4525 20.7888 13.7144 20.7606 13.9205 20.621C14.1266 20.4815 14.25 20.2489 14.25 20V10.7343L18.6166 4.42691C18.7754 4.19755 18.7938 3.89902 18.6643 3.65192C18.5349 3.40482 18.279 3.25 18 3.25H4ZM9.11665 10.0731L5.43143 4.75H16.5686L12.8834 10.0731C12.7965 10.1985 12.75 10.3474 12.75 10.5V18.8922L9.25 17.4922V10.5C9.25 10.3474 9.20348 10.1985 9.11665 10.0731ZM17 11.25C16.5858 11.25 16.25 11.5858 16.25 12C16.25 12.4142 16.5858 12.75 17 12.75H20C20.4142 12.75 20.75 12.4142 20.75 12C20.75 11.5858 20.4142 11.25 20 11.25H17ZM16.25 15C16.25 14.5858 16.5858 14.25 17 14.25H20C20.4142 14.25 20.75 14.5858 20.75 15C20.75 15.4142 20.4142 15.75 20 15.75H17C16.5858 15.75 16.25 15.4142 16.25 15ZM17 17.25C16.5858 17.25 16.25 17.5858 16.25 18C16.25 18.4142 16.5858 18.75 17 18.75H20C20.4142 18.75 20.75 18.4142 20.75 18C20.75 17.5858 20.4142 17.25 20 17.25H17Z";

/** MovieBox's category tile colours, used in its order and repeated. */
const TINTS = ["cat-blue", "cat-brown", "cat-plum", "cat-rust", "cat-slate"] as const;

/**
 * MovieBox-style category tiles: "All" (the filter page), the Luo / Luganda
 * libraries, then every VJ that actually has titles online.
 */
export function VjRail() {
  const luo = useQuery({
    queryKey: ["luo-titles", "luo"],
    queryFn: () => listLuoTitles("luo"),
    staleTime: 5 * 60 * 1000,
  });
  const luganda = useQuery({
    queryKey: ["luo-titles", "luganda"],
    queryFn: () => listLuoTitles("luganda"),
    staleTime: 5 * 60 * 1000,
  });

  const rows = (lang: LuoLanguage) => (lang === "luo" ? luo.data : luganda.data) ?? [];

  const vjTiles: Tile[] = (["luo", "luganda"] as LuoLanguage[]).flatMap((language) =>
    availableVjs(rows(language)).map((v) => ({
      label: v.name,
      to: (language === "luo" ? "/luo" : "/luganda") as Tile["to"],
      language,
      vjKey: v.key,
    })),
  );

  const tiles = [...LIBRARIES, ...vjTiles];

  const pick = (tile: Tile, index: number) => {
    const pool = rows(tile.language).filter(
      (t: LuoTitle) => (t.poster_url || t.backdrop_url) && matchesVj(t.vj, tile.vjKey),
    );
    const row = pool[index % Math.max(pool.length, 1)];
    return row?.backdrop_url ?? row?.poster_url ?? null;
  };

  const scroller = useRef<HTMLElement>(null);
  const [more, setMore] = useState({ left: false, right: false });

  const measure = () => {
    const el = scroller.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
  };

  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [tiles.length]);

  const slide = (direction: 1 | -1) => {
    const el = scroller.current;
    el?.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: "smooth" });
  };

  return (
    <div className="cat-wrap">
      <nav ref={scroller} onScroll={measure} aria-label="Browse translated movies" className="cat-row scrollbar-none">
        <Link
          to="/browse"
          search={{ type: "movie", genre: "", country: "", year: "", sort: "ForYou", page: 1 }}
          className="cat-tile cat-all"
        >
          <img src={allArt} alt="" className="cat-all-art" />
          <span className="cat-label">
            <span className="cat-name">All</span>
            <svg viewBox="0 0 24 24" fill="currentColor" className="cat-icon" aria-hidden>
              <path fillRule="evenodd" clipRule="evenodd" d={FILTER_ICON} />
            </svg>
          </span>
        </Link>
        {tiles.map((tile, i) => {
          const art = pick(tile, i);
          return (
            <Link
              key={`${tile.to}-${tile.vjKey || "all"}`}
              to={tile.to}
              search={tile.vjKey ? { vj: tile.vjKey } : {}}
              className={`cat-tile ${TINTS[i % TINTS.length]}`}
            >
              {art && <img src={art} alt="" decoding="async" className="cat-art" />}
              <span className="cat-shade" />
              <span className="cat-label">
                <span className="cat-name">{tile.label}</span>
              </span>
            </Link>
          );
        })}
      </nav>
      {more.left && (
        <button type="button" aria-label="Previous categories" onClick={() => slide(-1)} className="cat-arrow cat-arrow-left">
          <ChevronLeft className="size-5" />
        </button>
      )}
      {more.right && (
        <button type="button" aria-label="More categories" onClick={() => slide(1)} className="cat-arrow cat-arrow-right">
          <ChevronRight className="size-5" />
        </button>
      )}
    </div>
  );
}
