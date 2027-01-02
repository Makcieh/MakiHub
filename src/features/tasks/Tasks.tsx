import { Conflict } from "./Conflict";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  CalendarCheck2,
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  ListChecks,
  Pencil,
  Plus,
  Repeat2,
  Trash2,
} from "lucide-react";
import { Actions, Dialog, Field, Heading, Icon } from "../../components/ui";
import {
  data,
  go,
  modal,
  notify,
  update,
  useHub,
  visit,
} from "../../stores/hub";
import { reminder, useGames } from "../../stores/hub";
import { gamesForDay, dueOn } from "../../lib/plan";
import { Capture, Upcoming, Week, Archive } from "./Planner";
import { Board, prepareFocus } from "./Tools";
import { Habits, HabitActions } from "./Habits";
import { Timer, Gamepad2, Play, CopyPlus } from "lucide-react";
import { priorities } from "../../lib/model";
import { taskSchema, type Task } from "../../lib/model";
import {
  asDate,
  clockLabel,
  localDay,
  weekDays,
  weekOrder,
  planLabel,
} from "../../lib/plan";
import {
  agenda,
  changeMonth,
  monthGrid,
  nextDate,
  occurs,
  toggleDone,
  type Occurrence,
} from "../../lib/tasks";
import { ProjectLogo } from "../projects/ProjectLogo";
import "./tasks.css";

const namedDay = (date: string) =>
  asDate(date).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const addTask = (day: string, projectId?: string) =>
  modal({ kind: "task", day, projectId });
export function TaskDialog({
  item,
  at,
  day,
  projectId,
}: {
  item?: Task;
  at?: string;
  day?: string;
  projectId?: string;
}) {
  const projects = useHub((s) => s.data.projects);
  const [priority, setPriority] = useState(item?.priority ?? "Normal"),
    [steps, setSteps] = useState(
      item?.steps?.map((s) => s.label).join("\n") ?? "",
    );
  const [title, setTitle] = useState(item?.title ?? "");
  const [project, link] = useState(item?.projectId ?? projectId ?? "");
  const [start, setStart] = useState(item?.start ?? day ?? localDay());
  const [time, setTime] = useState(item?.time ?? at ?? "");
  const [end, setEnd] = useState(item?.end ?? ""),
    [notes, setNotes] = useState(item?.notes ?? ""),
    [label, setLabel] = useState(item?.label ?? "");
  const [repeat, setRepeat] = useState(
    item?.days?.length === 7 ? "Daily" : item?.days ? "Weekly" : "Once",
  );
  const [days, choose] = useState(item?.days ?? [asDate(start).getDay()]);
  const [error, fail] = useState("");
  function save(template = false) {
    if (end && (!time || end <= time))
      return fail("Choose a start time and a later end time.");
    const parsed = taskSchema.safeParse({
      id: item?.id ?? crypto.randomUUID(),
      title,
      notes,
      label: label.trim(),
      end: end || undefined,
      priority,
      doing: item?.doing,
      steps: [
        ...new Set(
          steps
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
        ),
      ].map((label) => ({
        label,
        done: item?.steps?.find((s) => s.label === label)?.done ?? [],
      })),
      start,
      projectId: project || undefined,
      time: time || undefined,
      days:
        repeat === "Daily" ? weekOrder : repeat === "Weekly" ? days : undefined,
      completed: item?.completed ?? [],
    });
    if (!parsed.success)
      return fail(
        !title.trim()
          ? "Enter a task name."
          : repeat === "Weekly" && !days.length
            ? "Pick at least one weekday."
            : "Check the date and time.",
      );
    const next = parsed.data;
    if (template) {
      update({
        templates: [
          { ...next, id: crypto.randomUUID(), completed: [], doing: [] },
          ...(data().templates ?? []),
        ],
      });
      return fail("Template saved. Use it from Quick add.");
    }
    if (item && !item.days && !next.days && item.start !== next.start)
      next.completed = [];
    update({
      tasks: item
        ? data().tasks.map((t) => (t.id === item.id ? next : t))
        : [next, ...data().tasks],
    });
    modal(null);
    const nextDay = nextDate(next, localDay());
    notify(
      (item ? "Task updated" : "Task scheduled") +
        " · " +
        namedDay(nextDay) +
        (next.time ? " · " + clockLabel(next.time) : ""),
    );
  }
  return (
    <Dialog title={item ? "Edit task" : "Schedule task"}>
      <form
        className="task-editor"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Task name">
          <input
            required
            maxLength={160}
            autoFocus
            value={title}
            placeholder="What needs doing?"
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
        <div className="task-fields">
          <Field label="Label">
            <input
              placeholder="Design, study…"
              maxLength={30}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </Field>
          <Field label="End time">
            <input
              type="time"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Notes">
          <textarea
            rows={2}
            placeholder="Details and links"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
        <Field label="Project">
          <select value={project} onChange={(e) => link(e.target.value)}>
            <option value="">Personal</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="task-fields">
          <Field label={repeat === "Once" ? "Date" : "Start date"}>
            <input
              type="date"
              required
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                if (e.target.value && repeat !== "Weekly")
                  choose([asDate(e.target.value).getDay()]);
              }}
            />
          </Field>
          <Field label="Time (optional)">
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </Field>
        </div>
        {time && (
          <Conflict
            day={start}
            days={
              repeat === "Once"
                ? undefined
                : repeat === "Daily"
                  ? [0, 1, 2, 3, 4, 5, 6]
                  : days
            }
            draft={{ id: "t" + item?.id, label: title, time, end }}
          />
        )}
        <div>
          <div
            className="segmented task-repeat"
            aria-label="Repeat"
            role="group"
          >
            {["Once", "Daily", "Weekly"].map((r) => (
              <button
                type="button"
                key={r}
                className={r === repeat ? "selected" : ""}
                aria-pressed={r === repeat}
                onClick={() => setRepeat(r)}
              >
                {r}
              </button>
            ))}
          </div>
          {repeat === "Weekly" && (
            <div className="day-picker">
              {weekOrder.map((d, i) => (
                <button
                  key={d}
                  type="button"
                  aria-label={weekDays[i]}
                  aria-pressed={days.includes(d)}
                  onClick={() =>
                    choose(
                      days.includes(d)
                        ? days.filter((x) => x !== d)
                        : [...days, d],
                    )
                  }
                >
                  {weekDays[i].slice(0, 3)}
                </button>
              ))}
            </div>
          )}
        </div>
        <Field label="Priority">
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as typeof priority)}
          >
            {priorities.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </Field>
        <Field label="Subtasks">
          <textarea
            rows={2}
            placeholder="One step per line"
            value={steps}
            onChange={(e) => setSteps(e.target.value)}
          />
        </Field>
        {time && (
          <p>
            MakiHub shows an in-app reminder at the scheduled time while
            running.
          </p>
        )}
        {item?.days && (
          <small>
            Changes apply to the recurring task. Checking it off completes one
            date.
          </small>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button className="secondary" type="button" onClick={() => save(true)}>
          <CopyPlus size={15} />
          Save as template
        </button>
        <Actions label={item ? "Save changes" : "Schedule task"}>
          {item && (
            <Icon
              icon={Trash2}
              label="Archive task"
              className="danger mr-auto"
              onClick={() =>
                modal({
                  kind: "confirm",
                  title: "Move task to archive?",
                  text: item.days
                    ? "Archive the repeating schedule and its history? You can restore it later."
                    : "Remove " + item.title + " from your schedule?",
                  label: "Archive",
                  action: () => {
                    update({
                      tasks: data().tasks.filter((t) => t.id !== item.id),
                      archive: [item, ...(data().archive ?? [])],
                    });
                    notify("Task archived", () => {
                      if (!data().tasks.some((t) => t.id === item.id))
                        update({
                          tasks: [item, ...data().tasks],
                          archive: data().archive?.filter(
                            (t) => t.id !== item.id,
                          ),
                        });
                      notify("Task restored");
                    });
                  },
                })
              }
            />
          )}
        </Actions>
      </form>
    </Dialog>
  );
}

export function TaskRow({
  entry,
  today,
  showDate,
}: {
  entry: Occurrence;
  today: string;
  showDate: boolean;
}) {
  const { task, date, done } = entry;
  const project = useHub((s) =>
    s.data.projects.find((p) => p.id === task.projectId),
  );
  const late = !done && date < today;
  const edit = () => modal({ kind: "task", item: task });
  const schedule = task.days
    ? planLabel({ repeat: "weekly", days: task.days })
    : "";
  return (
    <div className="entry-group">
      <div className={"row task-row" + (done ? " completed" : "")}>
        <Icon
          label={(done ? "Reopen " : "Complete ") + task.title}
          icon={done ? Check : Circle}
          size={21}
          className="task-check"
          onClick={() =>
            update({
              tasks: data().tasks.map((t) =>
                t.id === task.id ? toggleDone(t, date) : t,
              ),
            })
          }
        />
        <button className="text-left min-w-0 flex-1 task-detail" onClick={edit}>
          <b>{task.title}</b>{" "}
          {task.label && (
            <span
              className="label-chip"
              style={{
                color:
                  "hsl(" +
                  ([...task.label].reduce(
                    (n, c) => n + c.charCodeAt(0) * 37,
                    0,
                  ) %
                    360) +
                  " 68% var(--tag-light,72%))",
              }}
            >
              {task.label}
            </span>
          )}
          <small className="row">
            {task.days && <Repeat2 size={13} />}
            <span className="truncate">
              {[
                showDate || late ? namedDay(date) : "",
                task.priority === "High"
                  ? "High priority"
                  : task.priority === "Low"
                    ? "Low priority"
                    : "",
                task.doing?.includes(date) ? "In progress" : "",
                schedule,
                clockLabel(task.time) +
                  (task.end ? " – " + clockLabel(task.end) : ""),
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </small>
        </button>
        {!done && (
          <Icon
            icon={Play}
            label={"Focus on " + task.title}
            onClick={() => prepareFocus(task.id)}
          />
        )}
        {late && <small className="danger">Overdue</small>}
        {project && (
          <button
            className="row task-link"
            onClick={() => visit(project.url)}
            title={"Open " + project.name}
            aria-label={"Open " + project.name}
          >
            <span>
              <ProjectLogo project={project} />
            </span>
            <b className="truncate">{project.name}</b>
            <ArrowUpRight size={13} />
          </button>
        )}
        <Icon
          icon={Pencil}
          label={"Edit " + task.title}
          onClick={edit}
          size={15}
        />
      </div>
      {task.steps?.map((step, i) => (
        <label className="row step" key={i}>
          <input
            type="checkbox"
            checked={step.done.includes(date)}
            onChange={() =>
              update({
                tasks: data().tasks.map((t) =>
                  t.id !== task.id
                    ? t
                    : {
                        ...t,
                        steps: t.steps?.map((s, j) =>
                          i !== j
                            ? s
                            : {
                                ...s,
                                done: s.done.includes(date)
                                  ? s.done.filter((d) => d !== date)
                                  : [...s.done, date],
                              },
                        ),
                      },
                ),
              })
            }
          />
          {step.label}
        </label>
      ))}
    </div>
  );
}

export function Tasks() {
  const { tasks, projects } = useHub((s) => s.data);
  const [today, setToday] = useState(() => localDay());
  useEffect(() => {
    const timer = window.setInterval(() => setToday(localDay()), 15000);
    return () => window.clearInterval(timer);
  }, []);
  const [selection, select] = useState<string | null>(null);
  const [all, showAll] = useState(false);
  const [view, setView] = useState<string>(() =>
    location.hash === "#habits" ? "Habits" : "Agenda",
  );
  useEffect(() => {
    if (location.hash === "#habits")
      history.replaceState(null, "", location.pathname + location.search);
  }, []);
  const [filter, filterBy] = useState("");
  const day = selection ?? today;
  const games = useGames();
  const planned = filter || all ? [] : gamesForDay(games, day);
  const filtered = tasks.filter(
    (t) =>
      !filter ||
      (filter === "personal" ? !t.projectId : t.projectId === filter),
  );
  const entries = agenda(filtered, today, all ? null : day);
  const upcoming =
    !entries.length && !all
      ? agenda(filtered, day, null).find((e) => !e.done && e.date > day)
      : undefined;
  const completed = entries.filter((e) => e.done).length;
  const open = () =>
    addTask(
      all ? today : day,
      filter && filter !== "personal" ? filter : undefined,
    );
  function focus(date: string) {
    select(date === today ? null : date);
    showAll(false);
  }
  return (
    <>
      <Heading title="Tasks">
        {view === "Habits" ? (
          <HabitActions />
        ) : (
          <div className="row task-actions">
            <select
              aria-label="Filter tasks by project"
              value={filter}
              onChange={(e) => filterBy(e.target.value)}
            >
              <option value="">All projects & personal</option>
              <option value="personal">Personal</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button className="primary" onClick={open}>
              <Plus />
              New task
            </button>
          </div>
        )}
      </Heading>
      <div className="row between plan-tabs flex-wrap">
        <div className="segmented">
          {["Agenda", "Upcoming", "Board", "Week", "Habits", "Archive"].map(
            (v) => (
              <button
                key={v}
                className={v === view ? "selected" : ""}
                onClick={() => setView(v)}
              >
                {v}
              </button>
            ),
          )}
        </div>
        <button className="secondary" onClick={() => modal({ kind: "timer" })}>
          <Timer />
          Focus timer
        </button>
      </div>
      {view !== "Habits" && (
        <>
          {!all && <Conflict day={day} />}
          <Capture
            day={view === "Agenda" && !all ? day : today}
            projectId={filter && filter !== "personal" ? filter : undefined}
          />
        </>
      )}
      {view === "Board" ? (
        <Board day={day} inline filter={filter} />
      ) : view === "Week" ? (
        <Week tasks={filtered} day={day} choose={focus} />
      ) : view === "Upcoming" ? (
        <Upcoming tasks={filtered} />
      ) : view === "Habits" ? (
        <Habits full />
      ) : view === "Archive" ? (
        <Archive />
      ) : (
        <div className="task-layout">
          <section className="card agenda">
            <div className="row between">
              <div>
                <small>
                  {all ? "Overview" : day === today ? "Today" : "Agenda"}
                </small>
                <h2>{all ? "All tasks" : namedDay(day)}</h2>
              </div>
              <button className="secondary" onClick={() => showAll(!all)}>
                {all ? (
                  <>
                    <CalendarDays />
                    Day view
                  </>
                ) : (
                  <>
                    <ListChecks />
                    All tasks
                  </>
                )}
              </button>
            </div>
            {planned.map((g) => (
              <button
                key={g.id}
                className="row scheduled-link"
                onClick={() => modal({ kind: "plan", gameId: g.id })}
              >
                <Gamepad2 size={16} />
                {g.name}
                <small>{clockLabel(g.schedule?.time)}</small>
              </button>
            ))}
            {entries.length > 0 ? (
              <>
                <div className="row completion">
                  <progress
                    aria-label="Task progress"
                    max={entries.length}
                    value={completed}
                  />
                  <small>
                    {completed} of {entries.length} done
                  </small>
                </div>
                {["Overdue", "Scheduled", "Completed"].map((name) => {
                  const group = entries.filter(
                    (e) =>
                      (e.done
                        ? "Completed"
                        : e.date < today
                          ? "Overdue"
                          : "Scheduled") === name,
                  );
                  if (!group.length) return null;
                  const rows = group.map((entry) => (
                    <TaskRow
                      key={entry.task.id}
                      entry={entry}
                      today={today}
                      showDate={all}
                    />
                  ));
                  return name === "Completed" ? (
                    <details className="done-tasks" key={name}>
                      <summary>Completed · {group.length}</summary>
                      {rows}
                    </details>
                  ) : (
                    <section key={name} className="agenda-group">
                      <h3 className={name === "Overdue" ? "danger" : ""}>
                        {name} · {group.length}
                      </h3>
                      {rows}
                    </section>
                  );
                })}
              </>
            ) : (
              <div className="task-empty">
                <span className="chip">
                  <CalendarCheck2 />
                </span>
                <h3>
                  {all
                    ? "No tasks yet"
                    : planned.length
                      ? "No tasks scheduled"
                      : "Nothing scheduled"}
                </h3>
                <p>
                  {filter
                    ? "Try another filter or schedule a task."
                    : "Plan a personal task or link one to a project."}
                </p>
                <button className="secondary" onClick={open}>
                  <Plus />
                  Schedule task
                </button>
                {upcoming && (
                  <button
                    className="row next-task"
                    onClick={() => focus(upcoming.date)}
                  >
                    <span className="truncate">
                      Next · {namedDay(upcoming.date)} · {upcoming.task.title}
                    </span>
                    <ChevronRight size={15} />
                  </button>
                )}
              </div>
            )}
          </section>
          <aside className="card task-calendar">
            <div className="row between">
              <h3>
                {asDate(day).toLocaleDateString("en-US", {
                  month: "long",
                  year: "numeric",
                })}
              </h3>
              <div className="row">
                <Icon
                  icon={ChevronLeft}
                  label="Previous month"
                  onClick={() => focus(changeMonth(day, -1))}
                />
                <Icon
                  icon={ChevronRight}
                  label="Next month"
                  onClick={() => focus(changeMonth(day, 1))}
                />
              </div>
            </div>
            <div className="month-grid">
              {weekDays.map((name) => (
                <small key={name}>{name.slice(0, 2)}</small>
              ))}
              {monthGrid(day).map((d) => {
                const due = filtered.filter((t) => occurs(t, d));
                const pending = due.filter(
                  (t) => !t.completed.includes(d),
                ).length;
                const gameCount = filter
                  ? 0
                  : games.filter((g) => dueOn(g.schedule, d)).length;
                const label =
                  namedDay(d) +
                  (gameCount ? " · " + gameCount + " game(s)" : "") +
                  (due.length ? " · " + pending + " remaining" : "");
                return (
                  <button
                    key={d}
                    className={
                      d.slice(0, 7) !== day.slice(0, 7) ? "adjacent" : ""
                    }
                    aria-label={label}
                    title={label}
                    aria-pressed={!all && d === day}
                    aria-current={d === today ? "date" : undefined}
                    onClick={() => focus(d)}
                  >
                    {asDate(d).getDate()}
                    {!!gameCount && <i className="game-dot" />}
                    {!!due.length && (
                      <i className={pending ? "" : "finished"} />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="row between calendar-key">
              <small className="row">
                <i />
                Planned
                <i className="finished" />
                Done
                <i className="game-dot" />
                Games
              </small>
              <button className="secondary" onClick={() => focus(today)}>
                Today
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

export function TodayTasks({ date }: { date: Date }) {
  const tasks = useHub((s) => s.data.tasks);
  const day = localDay(date);
  const pending = agenda(tasks, day, day).filter((e) => !e.done);
  if (!pending.length) return null;
  return (
    <button
      className="row task-brief"
      onClick={() => go("Tasks")}
      title={pending.map((e) => e.task.title).join("\n")}
    >
      <CalendarCheck2 size={15} />
      {pending.length} {pending.length === 1 ? "task" : "tasks"} due
    </button>
  );
}

export function TaskReminders() {
  useEffect(() => {
    const seen = new Set<string>();
    let previousMinute = "";
    function check() {
      const now = new Date(),
        date = localDay(now),
        time = now.toTimeString().slice(0, 5);
      if (previousMinute !== date + time) {
        seen.clear();
        previousMinute = date + time;
      }
      const inbox = data().inbox ?? [];
      const ready = inbox.filter((m) => m.again && m.again <= Date.now());
      if (ready.length) {
        update({ inbox: inbox.filter((m) => !ready.includes(m)) });
        reminder(ready.map((m) => m.message).join(" · "));
      }
      const due = data().tasks.filter(
        (t) =>
          t.time === time &&
          occurs(t, date) &&
          !t.completed.includes(date) &&
          !seen.has(t.id),
      );
      const games = data().games.filter(
        (g) =>
          !g.hidden &&
          g.schedule?.time === time &&
          dueOn(g.schedule, date) &&
          !seen.has("game:" + g.id),
      );
      games.forEach((g) => seen.add("game:" + g.id));
      if (due.length || games.length) {
        due.forEach((t) => seen.add(t.id));
        reminder(
          "Due now · " +
            [
              ...due.map((t) => t.title),
              ...games.map((g) => "Play " + g.name),
            ].join(" · "),
        );
      }
    }
    check();
    const timer = window.setInterval(check, 15000);
    return () => window.clearInterval(timer);
  }, []);
  return null;
}
