import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { MusicDownloads } from "@/components/music/MusicDownloads";
import { MusicVideoPlayer } from "@/components/music/MusicVideoPlayer";
import { VideoCard } from "@/components/music/UgVideo";
import { PlayDetails, PlayLayout, PlayNotice, SideList, SideRow } from "@/components/youku/PlayLayout";
import { TitleActions } from "@/components/youku/TitleActions";
import { getMusicPage } from "@/lib/yt-music.functions";
import { formatViews, musicIdFromSlug, musicSlug, timeAgo } from "@/lib/yt-music-rules";

export const Route = createFileRoute("/music_/$slug")({
  loader: async ({ params }) => {
    const id = musicIdFromSlug(params.slug);
    const page = id && (await getMusicPage({ data: { id } }));
    if (!page) throw notFound();
    return page;
  },
  staleTime: 10 * 60_000,
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Music video | MOVIE MAX" }, { name: "robots", content: "noindex" }] };
    const { video } = loaderData;
    const title = `${video.title} — Watch & Download MP4, MP3 | MOVIE MAX`;
    const description = `Watch ${video.title} by ${video.artist} and download the video or the song on MOVIE MAX.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "video.other" },
        { property: "og:image", content: video.thumbnail },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:image", content: video.thumbnail },
      ],
    };
  },
  pendingComponent: () => (
    <PlayLayout player={<div className="aspect-video w-full animate-pulse bg-muted" />} panel={<div className="h-7 w-2/3 animate-pulse rounded bg-muted" />} />
  ),
  errorComponent: () => <Missing text="This song didn't load. Please try again in a moment." />,
  notFoundComponent: () => <Missing text="This music video wasn't found." />,
  component: MusicWatch,
});

function Missing({ text }: { text: string }) {
  return (
    <PlayLayout
      player={<PlayNotice>{text}</PlayNotice>}
      panel={<Link to="/music" className="inline-flex rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground">Back to music</Link>}
    />
  );
}

function MusicWatch() {
  const { video, description, related, server } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const [downloads, setDownloads] = useState(false);
  const more = useRef<HTMLElement>(null);
  const next = related[0];
  // Only after mount: the server cannot know whether there is a page to go back to.
  const [canGoBack, setCanGoBack] = useState(false);
  useEffect(() => setCanGoBack(router.history.canGoBack()), [router, video.id]);
  const beside = related.slice(0, 5);
  const under = related.length > 5 ? related.slice(5) : related;

  return (
    <>
      <PlayLayout
        player={
          <div data-watch-player>
            <MusicVideoPlayer
              key={video.id}
              video={video}
              server={server}
              onPrev={canGoBack ? () => router.history.back() : undefined}
              onNext={next ? () => void navigate({ to: "/music/$slug", params: { slug: musicSlug(next) } }) : undefined}
              onMore={under.length ? () => more.current?.scrollIntoView({ behavior: "smooth" }) : undefined}
              onDownload={() => setDownloads(true)}
            />
          </div>
        }
        panel={
          <>
            <PlayDetails
              title={video.title}
              highlight={
                video.artistSlug ? (
                  <Link to="/music-artist/$slug" params={{ slug: video.artistSlug }} className="font-medium text-foreground/85 hover:text-primary">{video.artist}</Link>
                ) : (
                  <span className="font-medium text-foreground/85">{video.artist}</span>
                )
              }
              meta={[formatViews(video.views), timeAgo(video.published, Date.now())]}
              description={description}
            />
            <TitleActions
              titleId={`yt-${video.id}`}
              titleName={video.title}
              description={description || null}
              cast={[]}
              sources={[]}
              downloadName={video.title}
              shareImage={video.thumbnail}
              onDownload={() => setDownloads(true)}
            />
            <SideList
              title="Up next"
              items={beside}
              render={(v) => (
                <Link key={v.id} to="/music/$slug" params={{ slug: musicSlug(v) }} className="block">
                  <SideRow image={v.thumbnail} title={v.title} meta={[v.artist, formatViews(v.views)].filter(Boolean).join(" · ")} />
                </Link>
              )}
            />
          </>
        }
        below={
          !!under.length && (
            <section ref={more} className="scroll-mt-24">
              <h2 className="section-title mb-3 sm:mb-4">Recommended for you</h2>
              <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
                {under.map((v) => <VideoCard key={v.id} video={v} />)}
              </div>
            </section>
          )
        }
      />
      <MusicDownloads video={video} server={server} open={downloads} onOpenChange={setDownloads} />
    </>
  );
}
