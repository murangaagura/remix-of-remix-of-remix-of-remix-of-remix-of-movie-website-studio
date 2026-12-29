import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Code2, Crown, Download, Gem, Languages, ListFilter, LogOut, MonitorSmartphone, Shield, Tv, User as UserIcon, Users } from "lucide-react";
import logoSrc from "@/assets/moviemax-logo.png";
import { AuthModal } from "@/components/auth/AuthModal";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useIsAdmin } from "@/hooks/useAuth";
import { useSubscription } from "@/hooks/useSubscription";
import { db as supabase } from "@/lib/db";
import { fdb } from "@/lib/fdb";
import { InstallAppButton } from "./InstallAppButton";
import { BROWSE_START } from "@/lib/browse-start";

const tool = "flex shrink-0 flex-col items-center gap-1 text-[10px] leading-none text-foreground/60 transition-colors hover:text-foreground";
const pill = "flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-foreground/[0.08] px-4 text-sm transition-colors hover:bg-foreground/[0.14]";

const TABS = [
  { to: "/", label: "Home" },
  { to: "/browse", label: "English" },
  { to: "/luo", label: "Luo" },
  { to: "/luganda", label: "Luganda" },
  { to: "/teso", label: "Teso" },
] as const;

/** Youku's play pages have no side menu; the main sections sit beside the logo. */
function PlayTabs() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const active = (to: string) => (to === "/" ? pathname.startsWith("/watch") : pathname.startsWith(to));
  return (
    <nav aria-label="Sections" className="flex shrink-0 items-center gap-6 pl-3 text-lg">
      {TABS.map((tab, i) => (
        <Link
          key={tab.to}
          to={tab.to}
          {...(tab.to === "/browse" ? { search: BROWSE_START } : {})}
          className={`${i > 0 ? "hidden xl:block" : ""} transition-colors ${active(tab.to) ? "text-foreground" : "text-foreground/60 hover:text-foreground"}`}
        >
          {tab.label}
        </Link>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger className="flex items-center gap-1 text-foreground/60 outline-none hover:text-foreground focus-visible:text-foreground">
          Categories <ChevronDown className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="z-[80] w-44">
          {TABS.slice(1).map((tab) => (
            <DropdownMenuItem key={tab.to} asChild className="xl:hidden">
              <Link to={tab.to} {...(tab.to === "/browse" ? { search: BROWSE_START } : {})}>{tab.label}</Link>
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem asChild><Link to="/category/$slug" params={{ slug: "movies" }}>Movies</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/category/$slug" params={{ slug: "drama" }}>Series</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/category/$slug" params={{ slug: "animation" }}>Animation</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/music">Music</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/channels">Channels</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/plans">Membership</Link></DropdownMenuItem>
          <DropdownMenuItem asChild><Link to="/tutorial">Tutorial</Link></DropdownMenuItem>
          <DropdownMenuItem asChild className="2xl:hidden"><Link to="/developer">Developer API</Link></DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}

const PERKS = [
  { icon: MonitorSmartphone, label: "Phone, tablet, PC" },
  { icon: Users, label: "Up to 5 devices" },
  { icon: Download, label: "Downloads" },
  { icon: Languages, label: "Luo, Luganda, Teso" },
] as const;

/** Youku's membership pop-up: offer card, benefit icons and one gold button. */
function Membership() {
  const { openSubscribe, subscribed } = useSubscription();
  return (
    <div className="hdr-pop-wrap">
      <button type="button" onClick={openSubscribe} className={`${pill} hdr-pill text-vip`}>
        <Gem className="size-5" /> Subscribe
      </button>
      <div className="hdr-pop hdr-pop-center" role="group" aria-label="Membership">
        <div className="hdr-panel">
          <div className="hdr-vip-card">
            <div className="min-w-0">
              <p className="hdr-vip-kicker">{subscribed ? "Membership active" : "MOVIE MAX Membership"}</p>
              <p className="hdr-offer">
                Watch <span className="hdr-highlight">every</span> movie and series
              </p>
              <p className="hdr-offer-sub">Full-length films and series in one place</p>
            </div>
            <Crown aria-hidden className="hdr-vip-mark" />
          </div>
          <ul className="hdr-perks">
            {PERKS.map(({ icon: Icon, label }) => (
              <li key={label}>
                <span><Icon className="size-5" /></span>
                {label}
              </li>
            ))}
          </ul>
          {subscribed ? (
            <Link to="/plans" className="hdr-gold-btn hdr-gold-btn-wide">View plans</Link>
          ) : (
            <button type="button" onClick={openSubscribe} className="hdr-gold-btn hdr-gold-btn-wide">Subscribe now</button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Youku's sign-in pop-up: who you are, then the membership offer. */
function Account() {
  const { isAdmin, user } = useIsAdmin();
  const { openSubscribe, subscribed } = useSubscription();
  const [authOpen, setAuthOpen] = useState(false);
  const staff = useQuery({
    queryKey: ["my-staff-role", user?.id],
    enabled: !!user && !isAdmin,
    queryFn: async () => {
      if (!user) return false;
      const { data } = await fdb.from("user_roles").select("*").eq("user_id", user.id).maybeSingle();
      return data?.role === "staff";
    },
  });

  const avatar = (
    <span className="grid size-5 place-items-center rounded-full bg-foreground/70 text-background">
      <UserIcon className="size-3.5" />
    </span>
  );
  const bigAvatar = (
    <span className="hdr-user-avatar"><UserIcon className="size-7" /></span>
  );
  const name = user?.email?.split("@")[0] ?? "My account";

  return (
    <div className="hdr-pop-wrap">
      {user ? (
        <Link to="/profile" aria-label="Account" className={`${pill} hdr-pill`}>
          {avatar}
          <span className="text-foreground/80">Me</span>
        </Link>
      ) : (
        <button type="button" onClick={() => setAuthOpen(true)} aria-label="Login" className={`${pill} hdr-pill`}>
          {avatar}
          <span className="text-foreground/80">Login</span>
        </button>
      )}
      <div className="hdr-pop hdr-pop-end" role="group" aria-label="Account">
        <div className="hdr-panel">
          <div className="hdr-user-card">
            {user ? (
              <Link to="/profile" className="hdr-user-row">
                {bigAvatar}
                <span className="min-w-0">
                  <span className="hdr-user-name"><span className="truncate">{name}</span><ChevronRight className="size-5 shrink-0" /></span>
                  <span className="hdr-user-sub truncate">{user.email}</span>
                </span>
              </Link>
            ) : (
              <button type="button" onClick={() => setAuthOpen(true)} className="hdr-user-row">
                {bigAvatar}
                <span className="min-w-0">
                  <span className="hdr-user-name">Login / Register<ChevronRight className="size-5 shrink-0" /></span>
                  <span className="hdr-user-sub">Keep your watch history on every device</span>
                </span>
              </button>
            )}
            {!subscribed && (
              <div className="hdr-user-offer">
                <div className="min-w-0">
                  <p className="hdr-vip-kicker">Join MOVIE MAX Membership</p>
                  <p className="hdr-offer truncate">
                    Enjoy <span className="hdr-highlight">every</span> movie and series
                  </p>
                </div>
                <button type="button" onClick={openSubscribe} className="hdr-gold-btn">Subscribe now</button>
              </div>
            )}
            {user && (
              <div className="hdr-user-links">
                <Link to="/profile"><UserIcon className="size-4" /> My profile</Link>
                {(isAdmin || !!staff.data) && (
                  <Link to="/admin"><Shield className="size-4" /> Admin panel</Link>
                )}
                <button type="button" onClick={() => void supabase.auth.signOut()}>
                  <LogOut className="size-4" /> Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <AuthModal open={authOpen} onOpenChange={setAuthOpen} />
    </div>
  );
}

/** The computer header: logo, search, membership pill, icon shortcuts and sign-in. */
export function WebHeader({ play = false, search }: { play?: boolean; search: ReactNode }) {
  return (
    <div className="hidden h-[76px] w-full items-center gap-5 pr-6 lg:flex xl:pr-12">
      <Link to="/" aria-label="MOVIE MAX home" className="flex min-w-[var(--sidebar-w)] shrink-0 items-center gap-2 pl-8">
        <img src={logoSrc} alt="" className="size-9 shrink-0 object-contain" />
        <span className="brand-logo-text whitespace-nowrap text-[26px] font-extrabold leading-none tracking-[0.06em]">MOVIE MAX</span>
      </Link>
      {play && <PlayTabs />}
      <div className="flex min-w-0 flex-1 justify-end">
        <div className="w-full min-w-0 max-w-[315px]">{search}</div>
      </div>
      <Membership />
      <Link to="/browse" search={BROWSE_START} className={`${tool} ${play ? "max-2xl:hidden" : ""}`}>
        <ListFilter className="size-5" /> Filter
      </Link>
      <Link to="/downloads" className={tool}>
        <Download className="size-5" /> Downloads
      </Link>
      <a href="https://livetv.movie-max.site/" target="_blank" rel="noopener" className={tool}>
        <Tv className="size-5" /> Live TV
      </a>
      <InstallAppButton tool />
      <Link to="/developer" aria-label="Developer dashboard" className={`${tool} ${play ? "max-2xl:hidden" : ""}`}>
        <Code2 className="size-5" /> API
      </Link>
      <Account />
    </div>
  );
}
