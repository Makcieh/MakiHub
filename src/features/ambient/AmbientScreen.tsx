import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AudioLines, Music2 } from "lucide-react";
import { useHub } from "../../stores/hub";
import { thumbnail, usePlayer } from "../../stores/player";
import { time } from "../../components/MiniPlayer";
import { type AmbientPreferences, type Track } from "../../lib/model";
import { localDay, clockLabel, asDate } from "../../lib/plan";
import { agenda } from "../../lib/tasks";
import { Forecast } from "../home/Forecast";
import { useFocus, useTick } from "../tasks/Focus";
import { ambientInfo } from "./useAmbient";

function Clock({ date }: { date: Date }) {
  const parts = new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).formatToParts(date);
  const period = parts.find((part) => part.type === "dayPeriod")?.value;
  return (
    <div className="ambient-clock">
      <time dateTime={date.toISOString()}>
        {parts
          .filter((part) => part.type !== "dayPeriod")
          .map((part) => part.value)
          .join("")
          .trim()}
        {period && <span>{period}</span>}
      </time>
      <div>
        {date.toLocaleDateString(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
        })}
      </div>
    </div>
  );
}

function Song({ track, playing }: { track: Track; playing: boolean }) {
  const [failed, fail] = useState(false);
  return (
    <div className="ambient-song">
      <div className="ambient-cover">
        {failed ? (
          <Music2 size="48%" />
        ) : (
          <img alt="" src={thumbnail(track)} onError={() => fail(true)} />
        )}
      </div>
      <div>
        <div className="ambient-kicker">
          <AudioLines size={15} />
          {playing ? "Now playing" : "In queue"}
        </div>
        <strong>{track.title}</strong>
        <span>{track.artist}</span>
      </div>
    </div>
  );
}

function Work({ today }: { today: string }) {
  const focus = useFocus();
  const seconds = useTick();
  const tasks = useHub((s) => s.data.tasks);
  const next = useMemo(
    () =>
      agenda(tasks, today, null).find(
        (row) => !row.done && (!focus.length || row.task.id !== focus.task),
      ),
    [tasks, today, focus.task, focus.length],
  );
  const due =
    next &&
    (next.date < today
      ? "Overdue"
      : next.date > today
        ? asDate(next.date).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          })
        : "");
  return (
    <div className="ambient-work">
      {focus.length > 0 && (
        <div className="ambient-timer">
          <span className="ambient-kicker">
            {!focus.end ? "Paused" : focus.rest ? "Break" : "Focus"}
          </span>
          <strong>{time(seconds)}</strong>
          {!focus.rest && <span className="truncate">{focus.title}</span>}
        </div>
      )}
      {next ? (
        <div>
          <span className="ambient-kicker">
            {["Up next", due, next.task.time && clockLabel(next.task.time)]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <strong>{next.task.title}</strong>
        </div>
      ) : (
        !focus.length && <div>All caught up</div>
      )}
    </div>
  );
}

export function AmbientScreen({
  options,
  dismiss,
}: {
  options: AmbientPreferences;
  dismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState(() => new Date());
  const track = useHub((s) => s.data.queue[s.data.index]);
  const playing = usePlayer((s) => s.playing);
  const place = useHub((s) => s.data.prefs.location);
  const info = ambientInfo(options);
  const featured = options.style === "Music";
  const work = options.style === "Productivity";
  const song = info.music && (playing || featured) && track;
  const weather = info.weather && place;
  const clock =
    info.clock ||
    (featured && !track && options.clock === undefined && info.music);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!clock && !work) return;
    let timer: number;
    function sync() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      setNow(new Date());
      timer = window.setTimeout(sync, 60000 - (Date.now() % 60000));
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [clock, work]);

  // A native modal keeps background controls inert and restores focus on close.
  // Wait for click, not pointerdown, so the wake gesture ends on this surface.
  return (
    <dialog
      ref={dialog}
      className="ambient-screen"
      aria-label="Ambient Mode. Click anywhere or press a key to return."
      data-overlay={!!(clock || song || weather || work)}
      data-featured={!!(featured && song)}
      onClick={dismiss}
      onCancel={dismiss}
      onAuxClick={dismiss}
      onContextMenu={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      {clock && <Clock date={now} />}
      {weather && <Forecast place={weather} compact />}
      {song && <Song key={song.video} track={song} playing={playing} />}
      {work && <Work today={localDay(now)} />}
    </dialog>
  );
}
