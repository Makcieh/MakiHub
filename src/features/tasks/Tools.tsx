import { useState } from "react";
import { Check, Circle, Trash2, Plus } from "lucide-react";
import { Dialog, Icon } from "../../components/ui";
import { data, modal, update, useHub } from "../../stores/hub";
import { localDay } from "../../lib/plan";
import { stage, moveTask, streak } from "../../lib/activity";
import { agenda } from "../../lib/tasks";
export { TimerStatus, Pomodoro, prepareFocus } from "./Focus";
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

export function Board({
  day,
  inline = false,
  filter = "",
}: {
  day: string;
  inline?: boolean;
  filter?: string;
}) {
  const tasks = useHub((s) => s.data.tasks);
  const [date, select] = useState(day),
    entries = agenda(
      tasks.filter(
        (t) =>
          !filter ||
          (filter === "personal" ? !t.projectId : t.projectId === filter),
      ),
      localDay(),
      date,
    );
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
  const body = (
    <>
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
          onClick={() =>
            modal({
              kind: "task",
              day: date,
              projectId: filter && filter !== "personal" ? filter : undefined,
            })
          }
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
    </>
  );
  return inline ? (
    <section className="sheet card">{body}</section>
  ) : (
    <Dialog title="Task board" wide>
      {body}
    </Dialog>
  );
}
