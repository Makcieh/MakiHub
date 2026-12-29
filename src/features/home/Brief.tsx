import { useState } from "react";
import {
  Bell,
  Play,
  Plus,
  ChevronDown,
  Timer,
  ArrowUpRight,
  CheckCheck,
  Clock3,
  Gamepad2,
  Music2,
  PanelsTopLeft,
  ListPlus,
} from "lucide-react";
import { Dialog, Icon } from "../../components/ui";
import { useHub, update, go, modal, useGames } from "../../stores/hub";
import { localDay, shiftDay, gamesForDay } from "../../lib/plan";
import { agenda } from "../../lib/tasks";
import { prepareFocus, useFocus } from "../tasks/Focus";
import { toggle, usePlayer } from "../../stores/player";
import type { Data } from "../../lib/model";

export function metrics(d: Data, day: string) {
  return [
    Math.floor(
      (d.sessions ?? [])
        .filter((s) => s.day === day)
        .reduce((n, s) => n + s.seconds, 0) / 60,
    ),
    Math.floor((d.listenSeconds?.[day] ?? 0) / 60),
    Math.floor(
      (d.playLog ?? [])
        .filter((s) => s.day === day)
        .reduce((n, s) => n + s.seconds, 0) / 60,
    ),
  ];
}
export function Inbox() {
  const { inbox = [] } = useHub((s) => s.data);
  function snooze(id: string, mins: number) {
    const when = new Date();
    if (mins === 0) when.setDate(when.getDate() + 1);
    else when.setMinutes(when.getMinutes() + mins);
    update({
      inbox: inbox.map((m) =>
        m.id === id ? { ...m, again: when.getTime(), read: true } : m,
      ),
    });
  }
  return (
    <Dialog title="Reminders" wide>
      {inbox.length ? (
        <>
          <div className="row between">
            <button
              className="secondary"
              onClick={() =>
                update({ inbox: inbox.map((m) => ({ ...m, read: true })) })
              }
            >
              <CheckCheck size={15} />
              Mark all read
            </button>
            <button
              onClick={() => update({ inbox: inbox.filter((m) => m.again) })}
            >
              Clear history
            </button>
          </div>
          {inbox.map((m) => (
            <section key={m.id} className="notice">
              <small>{new Date(m.at).toLocaleString()}</small>
              <h3 className={m.read ? "" : "on"}>{m.message}</h3>
              {m.again ? (
                <button
                  className="on"
                  onClick={() =>
                    update({
                      inbox: inbox.map((x) =>
                        x.id === m.id ? { ...x, again: undefined } : x,
                      ),
                    })
                  }
                >
                  Snoozed until {new Date(m.again).toLocaleString()} · Cancel
                </button>
              ) : (
                <div className="row">
                  <Clock3 size={14} /> Snooze{" "}
                  {[10, 60, 0].map((n, i) => (
                    <button
                      key={n}
                      className="secondary"
                      onClick={() => snooze(m.id, n)}
                    >
                      {["10 min", "1 hour", "Tomorrow"][i]}
                    </button>
                  ))}
                </div>
              )}
            </section>
          ))}
        </>
      ) : (
        <p>
          Task, game and focus reminders appear here, including ones silenced
          during focus.
        </p>
      )}
    </Dialog>
  );
}
export function BellButton() {
  const count = useHub((s) => s.data.inbox?.filter((n) => !n.read).length ?? 0);
  return (
    <button
      className="row bell"
      title="Reminders"
      aria-label={"Reminders · " + count + " unread"}
      onClick={() => modal({ kind: "inbox" })}
    >
      <Bell size={17} />
      {count > 0 && <b>{count}</b>}
    </button>
  );
}
export function Brief({ date }: { date: Date }) {
  const d = useHub((s) => s.data),
    games = useGames(),
    t = useFocus();
  const [expanded, show] = useState(false);
  const playing = usePlayer((s) => s.playing);
  const p = d.prefs,
    today = localDay(date);
  if (p.hideBrief) return null;
  const items = agenda(d.tasks, today, today);
  const ready = items.filter((x) => !x.done);
  const next = ready[0]?.task;
  const deadlines = d.projects
    .filter((p) => p.deadline && p.deadline >= today)
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!));
  const project = [...d.projects].sort(
    (a, b) => (b.opened ?? 0) - (a.opened ?? 0),
  )[0];
  const values = metrics(d, today),
    targets = [p.dailyFocus ?? 60, p.dailyMusic ?? 60, p.dailyPlay ?? 90];
  const icons = [Timer, Music2, Gamepad2];
  const planned = Array.from({ length: 8 }, (_, i) => shiftDay(today, i))
    .flatMap((day) => gamesForDay(games, day).map((g) => ({ g, day })))
    .find(
      ({ g, day }) =>
        g.schedule?.time && new Date(day + "T" + g.schedule.time) > date,
    );
  const minutes = planned
    ? Math.ceil(
        (+new Date(planned.day + "T" + planned.g.schedule!.time) - +date) /
          60000,
      )
    : 0;
  const actions = [
    {
      title: "Add task",
      icon: ListPlus,
      run: () => modal({ kind: "task", day: today }),
    },
    { title: "Add music", icon: Music2, run: () => modal({ kind: "song" }) },
    { title: "Games", icon: Gamepad2, run: () => go("Games") },
    { title: "Projects", icon: PanelsTopLeft, run: () => go("Projects") },
  ];
  return (
    <section className="brief">
      <div className="brief-main">
        <button
          className="brief-next"
          onClick={() =>
            t.length
              ? modal({ kind: "timer" })
              : next
                ? prepareFocus(next.id)
                : modal({ kind: "task", day: today })
          }
        >
          <span className="brief-symbol">
            {t.length || next ? (
              <Play size={17} fill="currentColor" />
            ) : (
              <Plus size={19} />
            )}
          </span>
          <div className="min-w-0 text-left">
            <small>
              {t.length
                ? t.rest
                  ? "Break"
                  : t.end
                    ? "Focusing"
                    : "Focus paused"
                : next
                  ? "Next task · " +
                    (items.length - ready.length) +
                    "/" +
                    items.length +
                    " done"
                  : "Plan your day"}
            </small>
            <b className="block truncate">
              {t.length ? t.title : (next?.title ?? "Add a task")}
            </b>
          </div>
        </button>
        <div className="row goals">
          {icons.map((I, i) => (
            <button
              key={i}
              className="goal"
              title={
                ["Focus", "Music", "Games"][i] +
                " · " +
                values[i] +
                " of " +
                targets[i] +
                " min"
              }
              onClick={() => show(!expanded)}
            >
              <span className="row">
                <I size={14} />
                {values[i]}m
              </span>
              <progress value={values[i]} max={targets[i]} />
            </button>
          ))}
        </div>
        <div className="row brief-actions">
          {actions.map((a) => (
            <Icon key={a.title} label={a.title} icon={a.icon} onClick={a.run} />
          ))}
          <Icon
            label="Activity and recent items"
            icon={ChevronDown}
            aria-expanded={expanded}
            onClick={() => show(!expanded)}
          />
        </div>
      </div>
      {expanded && (
        <div className="brief-more">
          <div className="resume">
            <h3>Pick up where you left off</h3>
            {deadlines.slice(0, 2).map((p) => (
              <button
                key={p.id}
                onClick={() => modal({ kind: "workspace", projectId: p.id })}
              >
                <Clock3 size={14} />
                {p.name} · Due {p.deadline}
              </button>
            ))}
            {project && (
              <button
                onClick={() =>
                  modal({ kind: "workspace", projectId: project.id })
                }
              >
                <ArrowUpRight size={14} />
                {project.name}
              </button>
            )}
            {d.queue[d.index] && (
              <button onClick={toggle}>
                <Music2 size={14} />
                {playing ? "Pause" : "Play"} · {d.queue[d.index].title}
              </button>
            )}
            {planned && (
              <button
                onClick={() => modal({ kind: "plan", gameId: planned.g.id })}
              >
                <Gamepad2 size={14} />
                {planned.g.name} · in {Math.floor(minutes / 60)}h {minutes % 60}
                m
              </button>
            )}
            {!project && !d.queue.length && !planned && (
              <p>Open a project, queue a song or schedule a game to start.</p>
            )}
          </div>
          <div>
            <span className="row between">
              <h3>Last 7 days</h3>
              <small>Focus · Music · Games</small>
            </span>
            <div className="week-bars">
              {Array.from({ length: 7 }, (_, i) => {
                const day = shiftDay(today, i - 6),
                  m = metrics(d, day);
                return (
                  <div
                    key={day}
                    title={day + " · " + m.join(" / ") + " minutes"}
                  >
                    <span>
                      {m.map((n, i) => (
                        <i
                          key={i}
                          style={{
                            height: Math.min(100, (100 * n) / targets[i]) + "%",
                          }}
                        />
                      ))}
                    </span>
                    <small>
                      {new Date(day + "T12:00").toLocaleDateString(undefined, {
                        weekday: "short",
                      })}
                    </small>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
