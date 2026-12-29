import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Flame, Search } from "lucide-react";
import { WebHeader } from "@/components/youku/WebHeader";
import { getHome, searchTitles } from "@/lib/catalog.functions";
import type { CatalogItem } from "@/lib/moviebox";
import { watchSlug } from "@/lib/watch-links";
import { useNativeApp } from "@/hooks/useNativeApp";
import { AppTopBar } from "./AppShell";

export function TopBar({ play = false }: { play?: boolean } = {}) {
  const native = useNativeApp();
  return native ? <AppTopBar /> : <WebTopBar play={play} />;
}

function WebTopBar({ play }: { play: boolean }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<CatalogItem[]>([]);
  const [focused, setFocused] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  // Youku opens a "hot searches" list under the box before anything is typed.
  const home = useQuery({
    queryKey: ["home"],
    queryFn: () => getHome(),
    enabled: focused,
    staleTime: 5 * 60_000,
  });
  const hot = (home.data?.trending?.length ? home.data.trending : (home.data?.rows[0]?.items ?? [])).slice(0, 10);
  const listed = suggestions.length > 0 ? suggestions : hot;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    if (q) {
      setSuggestions([]);
      navigate({ to: "/search", search: { q } });
    }
  };

  // Live recommendations while typing.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    const t = setTimeout(async () => {
      const items = await searchTitles({ data: { q } });
      setSuggestions(items.slice(0, 6));
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setFocused(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const searchForm = () => (
    <div ref={boxRef} className="relative">
      <form onSubmit={submit} role="search" className="hdr-search-box">
        <input
          aria-label="Search movies and series"
          placeholder="Search movies and series"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setFocused(true)}
          className="hdr-search-input"
        />
        {focused ? (
          <>
            <span aria-hidden className="hdr-search-split" />
            <button type="submit" className="hdr-search-go">Search</button>
          </>
        ) : (
          <button type="submit" aria-label="Search" className="hdr-search-icon">
            <Search className="size-[22px]" />
          </button>
        )}
      </form>

      {focused && listed.length > 0 && (
        <div className="hdr-search-panel">
          <span aria-hidden className="hdr-search-arrow" />
          <p className="hdr-search-heading">
            {suggestions.length > 0 ? <Search className="size-4" /> : <Flame className="size-4 fill-current" />}
            {suggestions.length > 0 ? "Suggestions" : "Hot searches"}
          </p>
          <ol className="hdr-hot-list">
            {listed.map((item, i) => (
              <li key={item.id}>
                <Link
                  to="/watch/$id"
                  params={{ id: watchSlug(item) }}
                  onClick={() => {
                    setFocused(false);
                    setSuggestions([]);
                  }}
                  className="hdr-hot-item"
                >
                  {suggestions.length === 0 && <span className="hdr-hot-rank" data-rank={i + 1}>{i + 1}</span>}
                  {item.poster ? <img src={item.poster} alt="" loading="lazy" className="hdr-hot-thumb" /> : <span className="hdr-hot-thumb" />}
                  <span className="hdr-hot-text">
                    <span className="truncate">{item.title}</span>
                    <span className="hdr-hot-meta">{[item.year, item.genre?.split(/[,·]/)[0]?.trim()].filter(Boolean).join(" · ")}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );

  return (
    <header className="youku-header pointer-events-auto fixed inset-x-0 top-0 z-50">
      {/* Phone: one row for brand, sections and account. */}
      <div className="flex w-full min-w-0 justify-center pb-1 lg:hidden">
        <AppTopBar floatNav />
      </div>
      <WebHeader play={play} search={searchForm()} />
    </header>
  );
}
