import { useState } from "react";
import { ArrowLeft, ArrowRight, Plus, ArchiveRestore } from "lucide-react";
import { Icon } from "../../components/ui";
import { data, modal, notify, update, useHub } from "../../stores/hub";
import { agenda, occurs } from "../../lib/tasks";
import { localDay, shiftDay, weekOf } from "../../lib/plan";
import { parseQuick, moveBlock, shortDay } from "../../lib/planning";
import type { Task } from "../../lib/model";
import { TaskRow } from "./Tasks";

export function Capture({
  day,
  projectId,
}: {
  day: string;
  projectId?: string;
}) {
  const [text, set] = useState("");
  const templates = useHub((s) => s.data.templates);
  function add(task: Task) {
    update({ tasks: [task, ...data().tasks] });
    set("");
    notify("Scheduled · " + task.title);
  }
  return (
    <form
      className="capture row"
      onSubmit={(e) => {
        e.preventDefault();
        try {
          const next = parseQuick(text, day);
          add({ ...next, id: crypto.randomUUID(), projectId, completed: [] });
        } catch (err) {
          notify(err);
        }
      }}
    >
      <Plus size={17} />
      <input
        aria-label="Quick task"
        placeholder="Quick add · Review website every Monday at 9 AM"
        required
        value={text}
        onChange={(e) => set(e.target.value)}
      />
      {!!templates?.length && (
        <select
          aria-label="Use template"
          value=""
          onChange={(e) => {
            const t = templates.find((t) => t.id === e.target.value);
            if (t)
              add({
                ...t,
                start: day,
                projectId: projectId ?? t.projectId,
                id: crypto.randomUUID(),
                completed: [],
                doing: [],
                steps: t.steps?.map((s) => ({ ...s, done: [] })),
              });
          }}
        >
          <option value="">Templates</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      )}
      <button className="secondary">Add</button>
    </form>
  );
}

export function Upcoming({ tasks }: { tasks: Task[] }) {
  const today = localDay();
  const [offset, set] = useState(0);
  const first = shiftDay(today, offset + 1);
  return (
    <div className="card sheet">
      <div className="row between">
        <h2>{offset ? "Next seven days" : "Starting tomorrow"}</h2>
        <div className="row">
          <Icon
            icon={ArrowLeft}
            disabled={!offset}
            label="Previous seven days"
            onClick={() => set(offset - 7)}
          />
          <Icon
            icon={ArrowRight}
            label="Next seven days"
            onClick={() => set(offset + 7)}
          />
        </div>
      </div>
      {Array.from({ length: 7 }, (_, i) => shiftDay(first, i)).map((day) => {
        const items = agenda(tasks, today, day);
        return (
          <section key={day}>
            <button
              className="group-day"
              onClick={() => modal({ kind: "task", day })}
            >
              {shortDay(day)} · {items.length} <Plus size={14} />
            </button>
            {items.map((e) => (
              <TaskRow
                key={e.task.id}
                entry={e}
                today={today}
                showDate={false}
              />
            ))}
          </section>
        );
      })}
    </div>
  );
}
export function Week({
  tasks,
  day,
  choose,
}: {
  tasks: Task[];
  day: string;
  choose: (d: string) => void;
}) {
  const days = weekOf(day);
  const [hour, set] = useState(8);
  const slots = [
    "",
    ...Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0") + ":00"),
  ];
  return (
    <div className="sheet card">
      <div className="row between flex-wrap">
        <h2>
          {shortDay(days[0])} – {shortDay(days[6])}
        </h2>
        <div className="row">
          <button className="secondary" onClick={() => choose(localDay())}>
            Today
          </button>
          <Icon
            icon={ArrowLeft}
            label="Previous week"
            onClick={() => choose(shiftDay(day, -7))}
          />
          <Icon
            icon={ArrowRight}
            label="Next week"
            onClick={() => choose(shiftDay(day, 7))}
          />
        </div>
      </div>
      <p>
        Drag a one-time task to a new hour. Click a repeating task to edit its
        schedule.
      </p>
      <div className="row flex-wrap my-2">
        {[0, 8, 16].map((n) => (
          <button
            key={n}
            className={hour === n ? "on" : "secondary"}
            onClick={() => set(n)}
          >
            {["Night", "Day", "Evening"][n / 8]} · {slots[n + 1]}
          </button>
        ))}
      </div>
      <div className="week-scroll">
        <div className="week-table">
          <span />
          {days.map((d) => (
            <b key={d} className={d === localDay() ? "on" : ""}>
              {shortDay(d)}
            </b>
          ))}
          {["", ...slots.slice(hour + 1, hour + 9)].map((slot) => (
            <div className="contents" key={slot}>
              <small>{slot || "Any"}</small>
              {days.map((d) => (
                <div
                  className="slot"
                  key={d}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData("text/makihub");
                    try {
                      update({
                        tasks: data().tasks.map((t) =>
                          t.id === id ? moveBlock(t, d, slot) : t,
                        ),
                      });
                    } catch (err) {
                      notify(err);
                    }
                  }}
                >
                  {tasks
                    .filter(
                      (t) =>
                        occurs(t, d) &&
                        (t.time?.slice(0, 2) ?? "") === slot.slice(0, 2),
                    )
                    .map((t) => (
                      <button
                        className="block-task"
                        key={t.id}
                        draggable={!t.days}
                        onDragStart={(e) =>
                          e.dataTransfer.setData("text/makihub", t.id)
                        }
                        onClick={() => modal({ kind: "task", item: t })}
                      >
                        <small>
                          {t.time}
                          {t.end ? "–" + t.end : ""}
                        </small>
                        {t.title}
                      </button>
                    ))}
                  <button
                    className="slot-add"
                    aria-label={"Add " + d + " " + slot}
                    onClick={() => modal({ kind: "task", day: d, at: slot })}
                  >
                    +
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
export function Archive() {
  const {
    archive = [],
    templates = [],
    tasks,
    sessions = [],
  } = useHub((s) => s.data);
  const count = tasks.reduce((sum, t) => sum + t.completed.length, 0);
  const minutes = Math.floor(
    sessions.reduce((sum, s) => sum + s.seconds, 0) / 60,
  );
  return (
    <div className="sheet card">
      <h2>Progress & archive</h2>
      <div className="summary-strip">
        {Array.from({ length: 7 }, (_, i) => shiftDay(localDay(), i - 6)).map(
          (day) => {
            const due = tasks.filter((t) => occurs(t, day)),
              done = due.filter((t) => t.completed.includes(day)).length;
            return (
              <div key={day}>
                <small>{shortDay(day).split(",")[0]}</small>
                <b>
                  {due.length
                    ? Math.round((done / due.length) * 100) + "%"
                    : "—"}
                </b>
                <small>
                  {done}/{due.length}
                </small>
              </div>
            );
          },
        )}
      </div>
      <p>
        {count} completions on active tasks · {minutes} focus minutes ·{" "}
        {new Set(sessions.map((s) => s.day)).size} focus days
      </p>
      {templates.map((t) => (
        <div key={t.id} className="row between mt-3">
          <span>Template · {t.title}</span>
          <button
            className="secondary"
            onClick={() =>
              update({ templates: templates.filter((x) => x.id !== t.id) })
            }
          >
            Remove template
          </button>
        </div>
      ))}
      {!archive.length && (
        <p className="mt-4">Archived tasks will appear here for recovery.</p>
      )}
      {archive.map((t) => (
        <div className="row between mt-3" key={t.id}>
          <span>{t.title}</span>
          <button
            className="secondary"
            onClick={() =>
              update({
                tasks: [t, ...tasks],
                archive: archive.filter((x) => x.id !== t.id),
              })
            }
          >
            <ArchiveRestore size={15} />
            Restore
          </button>
        </div>
      ))}
      {sessions.slice(0, 14).map((s, i) => (
        <p key={i} className="mt-3">
          {shortDay(s.day)} · {s.title} · {Math.ceil(s.seconds / 60)} min
        </p>
      ))}
    </div>
  );
}
