import { Forecast } from "./Forecast";
import {
  useEffect,
  useState,
  type ReactNode,
  createContext,
  useContext,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Circle,
  Clock3,
  Flame,
  GripVertical,
  ListChecks,
  NotebookPen,
  Timer,
  ChartColumn,
  Settings2,
  CalendarClock,
  Plus,
  Trash2,
} from "lucide-react";
import { Dialog, Field, Icon, Switch } from "../../components/ui";
import {
  data,
  go,
  modal,
  prefs,
  update,
  useHub,
  visit,
} from "../../stores/hub";
import { type Layout, type Mode, modes, widgets } from "../../lib/model";
import { sets } from "../../lib/activity";
import { localDay, weekDays, weekOrder } from "../../lib/plan";
import { agenda, toggleDone } from "../../lib/tasks";
import { Pomodoro } from "../tasks/Tools";
import { Habits } from "../tasks/Habits";
import { Stats } from "../games/Stats";
export const ModeContext = createContext<Mode>("Default");
function reorder(layout: Layout, a: number, b: number) {
  const rows = layout.slice();
  if (!rows[a] || !rows[b]) return layout;
  rows.splice(b, 0, ...rows.splice(a, 1));
  return rows;
}
function useLayout() {
  const mode = useContext(ModeContext);
  const layout = useHub((s) => s.data.prefs.layouts?.[mode]) ?? sets[mode];
  function save(rows: Layout) {
    prefs({ layouts: { ...data().prefs.layouts, [mode]: rows } });
  }
  return { layout, save, mode };
}
export function DashboardTools() {
  const mode = useContext(ModeContext),
    auto = useHub((s) => s.data.prefs.automatic);
  return (
    <div className="row dashboard-tools">
      <select
        aria-label="Smart mode"
        title="Smart mode"
        value={auto ? "Scheduled" : mode}
        onChange={(e) =>
          e.target.value === "Scheduled"
            ? modal({ kind: "modes" })
            : prefs({ automatic: false, mode: e.target.value as Mode })
        }
      >
        {modes.map((m) => (
          <option key={m}>{m}</option>
        ))}
        <option value="Scheduled">
          {auto ? "Auto · " + mode : "Schedule…"}
        </option>
      </select>
      <Icon
        label="Schedule modes"
        icon={CalendarClock}
        onClick={() => modal({ kind: "modes" })}
      />
      <Icon
        label="Customize dashboard"
        icon={Settings2}
        onClick={() => modal({ kind: "customize" })}
      />
    </div>
  );
}
export function Customize() {
  const { layout, save, mode } = useLayout();
  return (
    <Dialog title={"Customize · " + mode}>
      <p>
        Drag to reorder. Choose how many columns each widget uses in this mode.
      </p>
      <div className="widget-picker">
        {[
          ...layout.map((r) => r.name),
          ...widgets.filter((n) => !layout.some((r) => r.name === n)),
        ].map((n, i) => {
          const shown = !!layout[i];
          return (
            <div
              key={n}
              className="row widget-choice"
              draggable={shown}
              onDragStart={(e) =>
                e.dataTransfer.setData("text/widget", String(i))
              }
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const from = e.dataTransfer.getData("text/widget");
                if (from) save(reorder(layout, Number(from), i));
              }}
            >
              <button
                className="row flex-1"
                aria-pressed={shown}
                onClick={() =>
                  save(
                    shown
                      ? layout.filter((r) => r.name !== n)
                      : [...layout, { name: n, span: n === "Games" ? 2 : 1 }],
                  )
                }
              >
                {shown ? (
                  <Check size={16} className="on" />
                ) : (
                  <Plus size={16} />
                )}
                {n}
              </button>
              {shown && (
                <>
                  <select
                    aria-label={n + " width"}
                    value={layout[i].span}
                    onChange={(e) =>
                      save(
                        layout.map((r, j) =>
                          j === i ? { ...r, span: Number(e.target.value) } : r,
                        ),
                      )
                    }
                  >
                    {[1, 2, 3].map((k) => (
                      <option value={k} key={k}>
                        {k === 1 ? "Small" : k === 2 ? "Wide" : "Full"}
                      </option>
                    ))}
                  </select>
                  <Icon
                    icon={ArrowUp}
                    disabled={i === 0}
                    label={"Move " + n + " up"}
                    onClick={() => save(reorder(layout, i, i - 1))}
                  />
                  <Icon
                    icon={ArrowDown}
                    disabled={i === layout.length - 1}
                    label={"Move " + n + " down"}
                    onClick={() => save(reorder(layout, i, i + 1))}
                  />
                  <GripVertical size={16} />
                </>
              )}
            </div>
          );
        })}
      </div>
      <div className="row between">
        <button className="secondary" onClick={() => save(sets[mode])}>
          Reset layout
        </button>
        <button className="primary" onClick={() => modal(null)}>
          Done
        </button>
      </div>
    </Dialog>
  );
}
export function ModeSchedule() {
  const p = useHub((s) => s.data.prefs),
    rules = p.routines ?? [];
  const [mode, pick] = useState<Mode>("Work"),
    [from, start] = useState("09:00"),
    [until, end] = useState("17:00"),
    [days, choose] = useState([1, 2, 3, 4, 5]);
  return (
    <Dialog title="Smart modes">
      <Switch
        label="Use scheduled modes"
        value={!!p.automatic}
        onChange={(automatic) => prefs({ automatic })}
      />
      <p>
        Home follows the first matching rule in local time. Outside scheduled
        hours, it uses your default selection.
      </p>
      <Field label="Outside these hours">
        <select
          value={p.mode ?? "Default"}
          onChange={(e) => prefs({ mode: e.target.value as Mode })}
        >
          {modes.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </Field>
      {rules.map((r, i) => (
        <div className="row between" key={i}>
          <div>
            <b>
              {r.mode} · {r.from} – {r.until}
            </b>
            <small className="block">
              {weekDays
                .filter((_, i) => r.days.includes(weekOrder[i]))
                .map((v) => v.slice(0, 3))
                .join(", ")}
            </small>
          </div>
          <Icon
            icon={Trash2}
            label="Remove rule"
            onClick={() => prefs({ routines: rules.filter((_, j) => i !== j) })}
          />
        </div>
      ))}
      <div className="row mode-hours">
        <select
          aria-label="Scheduled mode"
          value={mode}
          onChange={(e) => pick(e.target.value as Mode)}
        >
          {modes.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <input
          aria-label="From"
          type="time"
          value={from}
          onChange={(e) => start(e.target.value)}
        />
        <input
          aria-label="Until"
          type="time"
          value={until}
          onChange={(e) => end(e.target.value)}
        />
      </div>
      <div className="day-picker">
        {weekOrder.map((d, i) => (
          <button
            key={d}
            aria-pressed={days.includes(d)}
            onClick={() =>
              choose(
                days.includes(d) ? days.filter((v) => v !== d) : [...days, d],
              )
            }
          >
            {weekDays[i].slice(0, 3)}
          </button>
        ))}
      </div>
      <button
        disabled={!days.length || !from || !until || from === until}
        className="primary"
        onClick={() =>
          prefs({
            automatic: true,
            routines: [...rules, { mode, from, until, days }],
          })
        }
      >
        <Plus />
        Schedule mode
      </button>
    </Dialog>
  );
}
function Today() {
  const tasks = useHub((s) => s.data.tasks),
    day = localDay();
  const items = agenda(tasks, day, day),
    done = items.filter((e) => e.done).length;
  return (
    <div className="today-list">
      <div className="row completion">
        <progress value={done} max={items.length || 1} />
        <small>
          {done} of {items.length} done
        </small>
      </div>
      {items.slice(0, 4).map(({ task, date, done }) => (
        <button
          key={task.id}
          className="row"
          onClick={() =>
            update({
              tasks: tasks.map((t) =>
                t.id === task.id ? toggleDone(t, date) : t,
              ),
            })
          }
        >
          {done ? <Check className="on" size={16} /> : <Circle size={15} />}
          <span className={"truncate " + (done ? "line-through" : "")}>
            {task.title}
          </span>
          <small>{date < day ? "Overdue" : task.time}</small>
        </button>
      ))}
      <div className="row between">
        <button
          className="selection-link"
          onClick={() => modal({ kind: "task" })}
        >
          + New task
        </button>
        <button onClick={() => go("Tasks")}>View all</button>
      </div>
    </div>
  );
}
function Weather() {
  const location = useHub((s) => s.data.prefs.location);
  const [now, tick] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => tick(new Date()), 15000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="clock-widget">
      <strong>
        {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
      </strong>
      {location ? (
        <>
          <b>{location.name}</b>
          <Forecast key={location.lat + "," + location.lon} place={location} />
          <button
            className="selection-link"
            onClick={() => visit("https://open-meteo.com/")}
          >
            Weather by Open-Meteo
          </button>
        </>
      ) : (
        <button className="selection-link" onClick={() => go("Settings")}>
          Set weather location →
        </button>
      )}
    </div>
  );
}
function Notes() {
  const value = useHub((s) => s.data.journal ?? "");
  return (
    <textarea
      className="quick-note"
      placeholder="Jot down an idea…"
      aria-label="Quick notes"
      value={value}
      onChange={(e) => update({ journal: e.target.value })}
    />
  );
}
const extra = {
  Clock: [Clock3, Weather],
  Today: [ListChecks, Today],
  Notes: [NotebookPen, Notes],
  Stats: [ChartColumn, Stats],
  Habits: [Flame, Habits],
  Focus: [Timer, Pomodoro],
} as const;
export function Dashboard({
  games,
  music,
  projects,
}: {
  games: ReactNode;
  music: ReactNode;
  projects: ReactNode;
}) {
  const { mode, layout, save } = useLayout();
  // Pins in the header don't need an empty Games panel. Keep drag indices tied
  // to the saved layout so playing or unpinning a game restores it in place.
  const visible =
    games === null ? layout.filter((item) => item.name !== "Games") : layout;
  return (
    <div className={"bento dashboard mode-" + mode}>
      {visible.map((entry, index) => {
        const i = layout.indexOf(entry);
        const { name, span } = entry;
        const alone =
          (!index || visible[index - 1].span === 3) &&
          (!visible[index + 1] || visible[index + 1].span === 3);
        const columns = visible.length < layout.length && alone ? 3 : span;
        const item = extra[name as keyof typeof extra],
          Icon = item?.[0],
          Panel = item?.[1];
        return (
          <div
            key={name}
            className={"widget span-" + span + " widget-" + name}
            style={{ gridColumn: "span " + columns }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const from = e.dataTransfer.getData("text/widget");
              if (from) {
                e.preventDefault();
                save(reorder(layout, Number(from), i));
              }
            }}
          >
            <span
              title="Drag to rearrange"
              draggable
              className="grip"
              onDragStart={(e) =>
                e.dataTransfer.setData("text/widget", String(i))
              }
            >
              <GripVertical size={16} />
            </span>
            {name === "Games" ? (
              games
            ) : name === "Music" ? (
              music
            ) : name === "Projects" ? (
              projects
            ) : (
              <>
                <div className="section-heading">
                  <h2>
                    <Icon />
                    {name === "Clock"
                      ? "Local time"
                      : name === "Stats"
                        ? "Gaming activity"
                        : name === "Notes"
                          ? "Quick notes"
                          : name}
                  </h2>
                </div>
                <section className="card widget-inner">
                  {name === "Stats" ? <Stats compact /> : <Panel />}
                </section>
              </>
            )}
          </div>
        );
      })}
      {!visible.length && (
        <button
          className="secondary"
          onClick={() => modal({ kind: "customize" })}
        >
          Add widgets
        </button>
      )}
    </div>
  );
}
