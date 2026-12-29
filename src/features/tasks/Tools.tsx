import { useEffect, useState } from "react";
import { create } from "zustand";
import {
  Check,
  Circle,
  RotateCcw,
  Trash2,
  Pause,
  Play,
  Plus,
  Timer,
} from "lucide-react";
import { Dialog, Icon } from "../../components/ui";
import { data, modal, update, useHub, reminder } from "../../stores/hub";
import { localDay } from "../../lib/plan";
import { stage, moveTask, streak } from "../../lib/activity";
import { agenda } from "../../lib/tasks";
import { time } from "../../components/MiniPlayer";

const timer = create(() => ({
  end: 0,
  remaining: 1500,
  rest: false,
  task: "",
  count: 0,
}));
function useSeconds() {
  const { end, remaining } = timer();
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    if (!end) return;
    tick(Date.now());
    const id = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(id);
  }, [end]);
  return end
    ? Math.max(0, Math.ceil((end - Math.max(now, Date.now())) / 1000))
    : remaining;
}
export function TimerStatus() {
  const { end, rest, count } = timer();
  const seconds = useSeconds();
  useEffect(() => {
    if (end && seconds === 0) {
      timer.setState({
        end: 0,
        rest: !rest,
        remaining: rest ? 1500 : 300,
        count: count + Number(!rest),
      });
      reminder(
        rest
          ? "Break finished · Ready to focus?"
          : "Focus complete · Take five minutes",
      );
    }
  }, [end, seconds, rest, count]);
  return end ? (
    <button className="row timer-chip" onClick={() => modal({ kind: "timer" })}>
      <Timer size={14} />
      {time(seconds)}
    </button>
  ) : null;
}
export function Pomodoro() {
  const { end, rest, task, count } = timer();
  const seconds = useSeconds();
  const tasks = useHub((s) => s.data.tasks);
  function reset(b: boolean) {
    timer.setState({ end: 0, rest: b, remaining: b ? 300 : 1500 });
  }
  return (
    <div className="pomodoro">
      <div className="segmented task-repeat">
        {["Focus", "Break"].map((v, i) => (
          <button
            key={v}
            className={rest === !!i ? "selected" : ""}
            onClick={() => reset(!!i)}
          >
            {v}
          </button>
        ))}
      </div>
      <strong>{time(seconds)}</strong>
      <select
        aria-label="Focus task"
        value={task}
        onChange={(e) => timer.setState({ task: e.target.value })}
      >
        <option value="">Free focus</option>
        {tasks.map((t) => (
          <option key={t.id} value={t.id}>
            {t.title}
          </option>
        ))}
      </select>
      <div className="row between">
        <button
          className="primary"
          onClick={() =>
            timer.setState(
              end
                ? { end: 0, remaining: seconds }
                : { end: Date.now() + seconds * 1000 },
            )
          }
        >
          {end ? <Pause /> : <Play />}
          {end ? "Pause" : "Start"}
        </button>
        <small>{count} finished</small>
        <Icon
          label="Reset timer"
          icon={RotateCcw}
          onClick={() => reset(rest)}
        />
      </div>
    </div>
  );
}
export function Habits() {
  const habits = useHub((s) => s.data.habits) ?? [],
    [name, set] = useState("");
  const today = localDay();
  return (
    <div className="habits">
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) {
            update({
              habits: [
                ...habits,
                { id: crypto.randomUUID(), name: name.trim(), dates: [] },
              ],
            });
            set("");
          }
        }}
      >
        <input
          aria-label="New habit"
          placeholder="New daily habit"
          maxLength={80}
          value={name}
          onChange={(e) => set(e.target.value)}
        />
        <button className="secondary" aria-label="Add habit">
          <Plus />
        </button>
      </form>
      {habits.map((h) => {
        const done = h.dates.includes(today);
        return (
          <div key={h.id} className="row habit-line">
            <button
              aria-pressed={done}
              className="row flex-1 min-w-0"
              onClick={() =>
                update({
                  habits: habits.map((v) =>
                    v.id === h.id
                      ? {
                          ...h,
                          dates: done
                            ? h.dates.filter((d) => d !== today)
                            : [...h.dates, today],
                        }
                      : v,
                  ),
                })
              }
            >
              {done ? <Check className="on" size={16} /> : <Circle size={16} />}
              <span className="truncate">{h.name}</span>
            </button>
            <small>{streak(h.dates, today)}d streak</small>
            <Icon
              label={"Remove " + h.name}
              size={15}
              icon={Trash2}
              onClick={() =>
                modal({
                  kind: "confirm",
                  title: "Remove habit?",
                  text: "Remove " + h.name + " and its history?",
                  label: "Remove",
                  action: () =>
                    update({ habits: habits.filter((v) => v.id !== h.id) }),
                })
              }
            />
          </div>
        );
      })}
      {!habits.length && <p>Check in daily to build a streak.</p>}
    </div>
  );
}

export function Board({ day }: { day: string }) {
  const tasks = useHub((s) => s.data.tasks);
  const [date, select] = useState(day),
    entries = agenda(tasks, localDay(), date);
  const columns = ["To do", "In progress", "Done"];
  function move(id: string, to: string) {
    const entry = entries.find((e) => e.task.id === id);
    if (entry)
      update({
        tasks: data().tasks.map((t) =>
          t.id === id ? moveTask(t, entry.date, to) : t,
        ),
      });
  }
  return (
    <Dialog title="Task board" wide>
      <div className="row between">
        <input
          aria-label="Board date"
          type="date"
          value={date}
          onChange={(e) => {
            if (e.target.value) select(e.target.value);
          }}
        />
        <button
          className="primary"
          onClick={() => modal({ kind: "task", day: date })}
        >
          <Plus />
          New task
        </button>
      </div>
      <div className="board">
        {columns.map((col) => {
          const rows = entries.filter((e) => stage(e.task, e.date) === col);
          return (
            <section
              key={col}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                move(e.dataTransfer.getData("text/task"), col);
              }}
            >
              <h3>
                {col} <small>{rows.length}</small>
              </h3>
              {rows.map(({ task, date: d }) => (
                <article
                  draggable
                  key={task.id}
                  onDragStart={(e) =>
                    e.dataTransfer.setData("text/task", task.id)
                  }
                >
                  <small>
                    {task.priority ?? "Normal"} ·{" "}
                    {d < date ? "Overdue" : (task.time ?? "Any time")}
                  </small>
                  <button
                    className="text-left"
                    onClick={() => modal({ kind: "task", item: task })}
                  >
                    {task.title}
                  </button>
                  <select
                    aria-label={"Status of " + task.title}
                    value={col}
                    onChange={(e) => move(task.id, e.target.value)}
                  >
                    {columns.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </article>
              ))}
            </section>
          );
        })}
      </div>
    </Dialog>
  );
}
