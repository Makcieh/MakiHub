import { useRef, useState } from "react";
import { data, update } from "../../stores/hub";
import { native } from "../../lib/desktop";
import type { Track } from "../../lib/model";

type Page = { tracks: Track[]; next: string };
type Results = Page & { query: string; error?: string };

export function useYouTubeSearch() {
  const [results, setResults] = useState<Results>();
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);

  function clear() {
    generation.current++;
    setResults(undefined);
  }

  async function search(text: string, more = false) {
    const query = text.trim();
    if (!query || busy) return;
    const request = ++generation.current;
    const current = more && results ? results : { query, tracks: [], next: "" };
    setResults({ ...current, error: undefined });
    setBusy(true);
    try {
      const page = await native<Page>("youtube_search", {
        query,
        cursor: current.next,
      });
      if (generation.current !== request) return;
      if(!more)update({recentSearches:[query,...(data().recentSearches??[]).filter(v=>v.toLowerCase()!==query.toLowerCase())].slice(0,12)});
      const seen = new Set(current.tracks.map((t) => t.video));
      setResults({
        query,
        tracks: [
          ...current.tracks,
          ...page.tracks.filter((t) => !seen.has(t.video)),
        ],
        next: page.next,
      });
    } catch (e) {
      if (generation.current === request)
        setResults({
          ...current,
          error: e instanceof Error ? e.message : String(e),
        });
    } finally {
      setBusy(false);
    }
  }
  return { results, busy, clear, search };
}
