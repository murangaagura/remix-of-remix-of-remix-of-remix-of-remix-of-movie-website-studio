import { useQuery } from "@tanstack/react-query";
import { prepareMusic, type MusicFormat } from "@/lib/music-server";

/** One song as a real file; keeps asking the music server until it is ready. */
export function useMusicFile(server: string | null, id: string, format: MusicFormat | null) {
  return useQuery({
    queryKey: ["music-file", server, id, format],
    enabled: !!server && !!format,
    queryFn: ({ signal }) => prepareMusic(server!, id, format!, signal),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "waiting" || status === "working" ? 1500 : false;
    },
    // Links from the music server last 12 hours; a failure is asked again on the next visit.
    staleTime: (query) => (query.state.data?.status === "error" ? 0 : 6 * 3600_000),
    refetchOnWindowFocus: false,
    retry: 2,
  });
}
