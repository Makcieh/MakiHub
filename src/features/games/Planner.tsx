import { Conflict } from "../tasks/Conflict";
import { gameAction } from "../../lib/playing";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Play,
  Square,
  Plus,
  Target,
  Trash2,
  Gamepad2,
  Pencil,
  CalendarPlus,
} from "lucide-react";
import {
  Actions,
  Dialog,
  Empty,
  Field,
  Icon,
  SearchBox,
  Switch,
} from "../../components/ui";
import {
  data,
  controlGame,
  useSessions,
  modal,
  notify,
  update,
  useGames,
} from "../../stores/hub";
import { useGameArtwork } from "./useGameArtwork";
import { playSchedule, type Game } from "../../lib/model";
import {
  asDate,
  clockLabel,
  dueOn,
  gamesForDay,
  localDay,
  planLabel,
  shiftDay,
  weekDays,
  weekOf,
  weekOrder,
} from "../../lib/plan";

function updateGame(id: string, partial: Partial<Game>) {
  update({
    games: data().games.map((g) => (g.id === id ? { ...g, ...partial } : g)),
  });
}
export function GameThumb({
  game,
  preferIcon = false,
}: {
  game: Game;
  preferIcon?: boolean;
}) {
  const { src, icon, onError } = useGameArtwork(
    game,
    preferIcon ? "icon" : "cover",
  );
  return (
    <span className={icon ? "plan-thumb file-icon" : "plan-thumb"}>
      {src ? (
        <img src={src} alt="" onError={onError} />
      ) : (
        <Gamepad2 size={19} />
      )}
    </span>
  );
}
export function FocusDialog() {
  const games = useGames();
  const [query, search] = useState("");
  const [picks, setPicks] = useState(
    () => new Set(games.filter((g) => g.focus).map((g) => g.id)),
  );
  const shown = games.filter((g) =>
    g.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <Dialog title="Choose focus games">
      <p>Keep a short list of games you want to play next.</p>
      <SearchBox value={query} set={search} placeholder="Search games" />
      <div className="picker focus-picker">
        {shown.map((g) => (
          <button
            type="button"
            key={g.id}
            aria-pressed={picks.has(g.id)}
            onClick={() => {
              const next = new Set(picks);
              if (next.has(g.id)) next.delete(g.id);
              else next.add(g.id);
              setPicks(next);
            }}
          >
            <GameThumb game={g} />
            <span className="truncate flex-1">{g.name}</span>
            {picks.has(g.id) ? <Check size={18} /> : <Plus size={16} />}
          </button>
        ))}
        {!shown.length && <p>No matching games.</p>}
      </div>
      <div className="row justify-end">
        <button className="secondary" onClick={() => modal(null)}>
          Cancel
        </button>
        <button
          className="primary"
          onClick={() => {
            const visible = new Set(games.map((g) => g.id));
            update({
              games: data().games.map((g) =>
                visible.has(g.id) ? { ...g, focus: picks.has(g.id) } : g,
              ),
            });
            modal(null);
            notify("Focus updated");
          }}
        >
          Save focus ({picks.size})
        </button>
      </div>
    </Dialog>
  );
}
export function PlanDialog({ gameId, day }: { gameId?: string; day?: string }) {
  const games = useGames();
  const [id, pick] = useState(gameId ?? "");
  const game = games.find((g) => g.id === id);
  return (
    <Dialog title={game?.schedule ? "Edit play schedule" : "Schedule a game"}>
      {!gameId && (
        <Field label="Game">
          <select autoFocus value={id} onChange={(e) => pick(e.target.value)}>
            <option value="" disabled>
              Choose a game
            </option>
            {[...games]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                  {g.schedule ? " · Scheduled" : ""}
                </option>
              ))}
          </select>
        </Field>
      )}
      {game ? (
        <PlanForm key={game.id} game={game} day={day} />
      ) : (
        <p>Choose a game to set a date or a repeating weekly schedule.</p>
      )}
    </Dialog>
  );
}
function PlanForm({ game, day }: { game: Game; day?: string }) {
  const plan = game.schedule;
  const [minutes, setMinutes] = useState(String(game.planMinutes ?? 60));
  const [focus, setFocus] = useState(!!game.focus);
  const [weekly, setWeekly] = useState(plan ? plan.repeat === "weekly" : !day);
  const [date, setDate] = useState(
    plan?.repeat === "once" ? plan.date : (day ?? localDay()),
  );
  const [time, setTime] = useState(plan?.time ?? "");
  const [days, setDays] = useState(
    plan?.repeat === "weekly" ? plan.days : day ? [asDate(day).getDay()] : [],
  );
  const [error, fail] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const result = playSchedule.safeParse(
          weekly
            ? { repeat: "weekly", days, time: time || undefined }
            : { repeat: "once", date, time: time || undefined },
        );
        if (!result.success)
          return fail(
            weekly ? "Choose at least one day." : "Choose a valid date.",
          );
        updateGame(game.id, {
          focus,
          schedule: result.data,
          planMinutes: time ? Number(minutes) : undefined,
        });
        modal(null);
        notify(
          game.name +
            " · " +
            planLabel(result.data) +
            " · " +
            clockLabel(result.data.time),
        );
      }}
    >
      <div className="row">
        <GameThumb game={game} />
        <div className="min-w-0">
          <h3 className="truncate">{game.name}</h3>
          <small>{game.platform}</small>
        </div>
      </div>
      <div className="segmented schedule-type">
        <button
          type="button"
          className={weekly ? "selected" : ""}
          aria-pressed={weekly}
          onClick={() => setWeekly(true)}
        >
          Every week
        </button>
        <button
          type="button"
          className={weekly ? "" : "selected"}
          aria-pressed={!weekly}
          onClick={() => setWeekly(false)}
        >
          Once
        </button>
      </div>
      {weekly ? (
        <fieldset>
          <legend>Repeat on</legend>
          <div className="day-picker">
            {weekDays.map((label, i) => {
              const value = weekOrder[i],
                active = days.includes(value);
              return (
                <button
                  key={label}
                  type="button"
                  title={label}
                  aria-label={label}
                  aria-pressed={active}
                  onClick={() =>
                    setDays(
                      active
                        ? days.filter((d) => d !== value)
                        : [...days, value],
                    )
                  }
                >
                  {label.slice(0, 3)}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <Field label="Date">
          <input
            type="date"
            required
            min={localDay()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </Field>
      )}
      <Field label="Start time (optional)">
        <input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
        />
      </Field>
      <Switch label="Keep in Focus" value={focus} onChange={setFocus} />
      <p>Appears on Home on the scheduled day. You decide when to launch.</p>
      {error && <p className="error">{error}</p>}
      {time && (
        <>
          <Field label="Planned minutes">
            <input
              type="number"
              min="1"
              max="1440"
              required
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </Field>
          <Conflict
            day={weekly ? localDay() : date}
            days={weekly ? days : undefined}
            draft={{
              id: "g" + game.id,
              label: game.name,
              time,
              minutes: Number(minutes),
            }}
          />
        </>
      )}
      <Actions label="Save schedule">
        {plan && (
          <button
            type="button"
            className="row danger mr-auto"
            onClick={() => {
              updateGame(game.id, { schedule: undefined });
              modal(null);
              notify("Schedule removed");
            }}
          >
            <Trash2 size={15} />
            Remove
          </button>
        )}
      </Actions>
    </form>
  );
}
export function Schedule({ games }: { games: Game[] }) {
  const [today, refresh] = useState(() => localDay());
  const [chosen, select] = useState<string | null>(null);
  const [all, showAll] = useState(false);
  useEffect(() => {
    const tick = setInterval(() => refresh(localDay()), 30000);
    return () => clearInterval(tick);
  }, []);
  const day = chosen ?? today;
  const week = weekOf(day);
  const session = useSessions();
  const shown = all
    ? games
        .filter((g) => g.schedule)
        .sort((a, b) => a.name.localeCompare(b.name))
    : gamesForDay(games, day);
  const month = asDate(day).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  const openPlan = () => modal({ kind: "plan", day: all ? undefined : day });
  return (
    <section className="schedule stack">
      <div className="row between">
        <div className="row">
          {!all && (
            <>
              <Icon
                label="Previous week"
                icon={ChevronLeft}
                onClick={() => select(shiftDay(day, -7))}
              />
              <h2>{month}</h2>
              <Icon
                label="Next week"
                icon={ChevronRight}
                onClick={() => select(shiftDay(day, 7))}
              />
            </>
          )}
          <button
            className="secondary"
            onClick={() => {
              select(null);
              showAll(false);
            }}
          >
            Today
          </button>
          <button className="secondary" onClick={() => showAll(!all)}>
            {all ? "Week view" : "All plans"}
          </button>
        </div>
        <button className="primary" disabled={!games.length} onClick={openPlan}>
          <CalendarPlus />
          Schedule game
        </button>
      </div>
      {!all && (
        <div className="week-strip">
          {week.map((date, i) => {
            const count = games.filter((g) => dueOn(g.schedule, date)).length;
            return (
              <button
                key={date}
                onClick={() => select(date)}
                aria-pressed={date === day}
                aria-current={date === today ? "date" : undefined}
              >
                <span>
                  {date === today ? "Today" : weekDays[i].slice(0, 3)}
                </span>
                <b>{asDate(date).getDate()}</b>
                <small>
                  {count ? count + (count === 1 ? " game" : " games") : "—"}
                </small>
              </button>
            );
          })}
        </div>
      )}
      {shown.length ? (
        <div className="plan-list">
          {shown.map((g) => (
            <div className="row scheduled-game" key={g.id}>
              <button
                className="row"
                title={gameAction(session(g)) + " " + g.name}
                onClick={() => controlGame(g, session(g))}
              >
                <GameThumb game={g} />
                <div className="min-w-0 text-left">
                  <h3 className="truncate">{g.name}</h3>
                  <small>{planLabel(g.schedule!)}</small>
                </div>
              </button>
              {g.focus && <Target size={17} className="on" />}
              <b>{clockLabel(g.schedule?.time)}</b>
              <Icon
                icon={Pencil}
                label={"Edit schedule for " + g.name}
                onClick={() => modal({ kind: "plan", gameId: g.id })}
              />
              <Icon
                icon={
                  session(g)?.multiple ? Gamepad2 : session(g) ? Square : Play
                }
                className={
                  session(g) && !session(g)?.multiple
                    ? "secondary stop-action"
                    : "secondary"
                }
                label={
                  (session(g) ? gameAction(session(g)) : "Play") + " " + g.name
                }
                onClick={() => controlGame(g, session(g))}
              />
            </div>
          ))}
        </div>
      ) : (
        <Empty
          icon={CalendarDays}
          title={
            games.length
              ? all
                ? "No schedules yet"
                : "Nothing planned for " +
                  asDate(day).toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "short",
                    day: "numeric",
                  })
              : "Add a game to start planning"
          }
        >
          {games.length ? (
            <button className="secondary" onClick={openPlan}>
              <Plus />
              Schedule a game
            </button>
          ) : (
            <button
              className="secondary"
              onClick={() => modal({ kind: "game" })}
            >
              Add game
            </button>
          )}
        </Empty>
      )}
    </section>
  );
}
export function TodayGames({ games, date }: { games: Game[]; date: Date }) {
  const session = useSessions();
  const today = gamesForDay(games, localDay(date));
  if (!today.length) return null;
  return (
    <section className="row today-games">
      <h2>
        <CalendarDays />
        Today
      </h2>
      {today.map((g) => (
        <button
          key={g.id}
          className="row"
          onClick={() => controlGame(g, session(g))}
          title={gameAction(session(g)) + " " + g.name}
        >
          <GameThumb game={g} />
          <span className="truncate">{g.name}</span>
          <small>{clockLabel(g.schedule?.time)}</small>
          {session(g)?.multiple ? (
            <Gamepad2 size={16} />
          ) : session(g) ? (
            <Square size={14} fill="currentColor" className="stop-action" />
          ) : (
            <Play size={14} />
          )}
        </button>
      ))}
    </section>
  );
}
