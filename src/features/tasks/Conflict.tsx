import { useMemo } from "react";
import { localDay } from "../../lib/plan";
import { conflicts, firstOverlap, type Slot } from "../../lib/agenda";
import { useGames, useHub } from "../../stores/hub";

export function Conflict({
  day,
  days,
  draft,
}: {
  day: string;
  days?: number[];
  draft?: Slot;
}) {
  const tasks = useHub((s) => s.data.tasks),
    games = useGames();
  const hits = useMemo(() => {
    if (!draft) return conflicts(tasks, games, day);
    const match = firstOverlap(
      tasks,
      games,
      days && day && day < localDay() ? localDay() : day,
      days,
      draft,
    );
    return match
      ? [match.day + " · " + match.hit.time + " · " + match.hit.label]
      : [];
  }, [tasks, games, day, days, draft]);
  if (!hits.length) return null;
  return (
    <div role="status" className="clash">
      <b>
        {draft ? "Overlaps with" : "Schedule overlaps"}
        {days ? " · four-week preview" : ""}
      </b>
      {hits.map((text, i) => (
        <div key={i}>{text}</div>
      ))}
      <small>
        Tasks without an end time count as 30 minutes. You can keep both plans.
      </small>
    </div>
  );
}
