import { useMemo, useState } from "react";
import {
  Check,
  Circle,
  Flame,
  GripVertical,
  Layers,
  MoonStar,
  Pencil,
  Plus,
  Sun,
  SunMoon,
  Sunrise,
  Trash2,
} from "lucide-react";
import { Dialog, Field, Icon, Switch } from "../../components/ui";
import { data, modal, update, useHub } from "../../stores/hub";
import { asDate, clockLabel, localDay } from "../../lib/plan";
import {
  checkIn,
  commonDates,
  dailyHabits,
  inWindow,
  removeGroup,
  sortedGroups,
} from "../../lib/habits";
import type { Habit, HabitGroup } from "../../lib/model";
import "./habits.css";

const empty: Habit[] = [];
const noGroups: HabitGroup[] = [];
const dragType = "application/x-makihub-habit";
type Daily = ReturnType<typeof dailyHabits>;
const timeRange = (g: HabitGroup) =>
  g.from && g.until
    ? clockLabel(g.from) + " – " + clockLabel(g.until)
    : "Any time";
const nowTime = (date: Date) => date.toTimeString().slice(0, 5);

function NewGroup() {
  return (
    <button className="primary" onClick={() => modal({ kind: "habitGroup" })}>
      <Plus /> New group
    </button>
  );
}

export function HabitActions() {
  const hasGroups = useHub((s) => !!s.data.habitGroups?.length);
  if (!hasGroups) return null;
  return (
    <div className="row">
      <button className="secondary" onClick={() => modal({ kind: "habit" })}>
        <Plus /> New habit
      </button>
      <NewGroup />
    </div>
  );
}
function Overview({ stats, count }: { stats: Daily; count: number }) {
  const { completed, week, top } = stats;
  const percent = count ? Math.round((100 * completed) / count) : 0;
  return (
    <section className="habit-overview card" aria-label="Today's habit groups">
      <div className="row">
        <div
          className="habit-ring"
          style={{
            backgroundImage:
              "conic-gradient(var(--accent) " + percent + "%, var(--track) 0)",
          }}
        >
          <b>{percent}%</b>
        </div>
        <div>
          <small>Groups today</small>
          <h2>
            {count ? completed + " of " + count + " done" : "Daily habits"}
          </h2>
        </div>
      </div>
      <div className="row best-run">
        <Flame size={38} aria-hidden />
        <div className="min-w-0">
          <small>Top streak</small>
          <h2>
            {top ? top.run + (top.run === 1 ? " day" : " days") : "0 days"}
          </h2>
          <span className="block truncate" title={top?.name}>
            {top?.name ?? "Check in to start"}
          </span>
        </div>
      </div>
      <div className="habit-week">
        <small>Last 7 days</small>
        <div className="habit-bars">
          {week.map(({ day, count: hits }) => {
            const date = asDate(day);
            const label =
              date.toLocaleDateString("en-US", {
                weekday: "long",
                month: "short",
                day: "numeric",
              }) +
              " · " +
              hits +
              " groups completed";
            return (
              <span key={day} title={label} role="img" aria-label={label}>
                <i>
                  <i
                    style={{
                      height: count ? (100 * hits) / count + "%" : "0%",
                    }}
                  />
                </i>
                {date.toLocaleDateString("en-US", { weekday: "narrow" })}
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function addHabit(name: string, groupId?: string) {
  update({
    habits: [
      ...(data().habits ?? []),
      {
        id: crypto.randomUUID(),
        name: name.trim(),
        groupId: groupId || undefined,
        dates: [],
      },
    ],
  });
}

function QuickHabit({ group }: { group: HabitGroup }) {
  const [value, set] = useState("");
  const where = group.name;
  return (
    <form
      className="quick-habit row"
      onSubmit={(e) => {
        e.preventDefault();
        if (!value.trim()) return;
        addHabit(value, group.id);
        set("");
      }}
    >
      <input
        aria-label={"New habit in " + where}
        value={value}
        onChange={(e) => set(e.target.value)}
        placeholder="Add a habit"
        maxLength={80}
      />
      <button
        type="submit"
        className="icon"
        aria-label={"Add habit to " + where}
        disabled={!value.trim()}
      >
        <Plus size={17} />
      </button>
    </form>
  );
}

function HabitRow({ habit }: { habit: Habit }) {
  return (
    <div
      className="habit-item row"
      draggable
      title={habit.name + " · Drag to another group"}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData(dragType, habit.id);
      }}
    >
      <GripVertical size={15} aria-hidden />
      <span className="habit-name">{habit.name}</span>
      <Icon
        icon={Pencil}
        size={14}
        label={"Edit habit " + habit.name}
        onClick={() => modal({ kind: "habit", id: habit.id })}
      />
    </div>
  );
}

function GroupCard({
  section,
  time,
  full,
}: {
  section: Daily["sections"][number];
  time: string;
  full: boolean;
}) {
  const { group, items, run, done } = section;
  const { name, from } = group;
  const tone = !from
    ? "any"
    : from < "06:00"
      ? "early"
      : from < "12:00"
        ? "morning"
        : from < "18:00"
          ? "afternoon"
          : "evening";
  const Glyph = {
    any: Layers,
    early: SunMoon,
    morning: Sunrise,
    afternoon: Sun,
    evening: MoonStar,
  }[tone];
  const current = inWindow(group, time);
  const action = done ? "Undo check-in for " + name : "Check in " + name;
  return (
    <section
      className={"habit-group" + (full ? " card" : "")}
      aria-label={name}
      data-tone={tone}
      data-current={current || undefined}
      data-done={done || undefined}
      onDragOver={(e) => {
        if (!full || !e.dataTransfer.types.includes(dragType)) return;
        e.preventDefault();
        e.currentTarget.dataset.drop = "true";
      }}
      onDragLeave={(e) => {
        if (!(
          e.relatedTarget instanceof Node &&
          e.currentTarget.contains(e.relatedTarget)
        ))
          delete e.currentTarget.dataset.drop;
      }}
      onDrop={(e) => {
        delete e.currentTarget.dataset.drop;
        const id = e.dataTransfer.getData(dragType);
        if (!full || !id) return;
        e.preventDefault();
        const habits = data().habits ?? [];
        if (habits.some((h) => h.id === id && h.groupId !== group.id))
          update({
            habits: habits.map((h) =>
              h.id === id ? { ...h, groupId: group.id } : h,
            ),
          });
      }}
    >
      <div className="habit-group-head row">
        {full && (
          <span className="habit-symbol">
            <Glyph size={22} />
          </span>
        )}
        <div className="flex-1 min-w-0">
          <div className="row">
            <h3 title={name} className="truncate">
              {name}
            </h3>
            {current && <span className="habit-now">Now</span>}
          </div>
          <small>{timeRange(group)}</small>
        </div>
        {full && (
          <Icon
            icon={Pencil}
            size={15}
            label={"Edit group " + name}
            onClick={() => modal({ kind: "habitGroup", id: group.id })}
          />
        )}
      </div>
      <div className="habit-check-row row">
        <button
          type="button"
          className="habit-check row"
          aria-label={action}
          title={action}
          aria-pressed={done}
          onClick={() =>
            update({
              habitGroups: checkIn(
                data().habitGroups ?? [],
                group.id,
                localDay(),
              ),
            })
          }
        >
          {done ? <Check size={17} /> : <Circle size={16} />}
          {done ? "Done today" : "Check in"}
        </button>
        <span
          className="habit-run"
          role="img"
          data-active={!!run}
          aria-label={run + "-day streak"}
          title={
            run +
            "-day streak" +
            (run && !done ? " · Check in today to keep it going" : "")
          }
        >
          <Flame size={18} aria-hidden />
          {run}
          {full && (run === 1 ? " day" : " days")}
        </span>
      </div>
      {full && (
        <>
          {items.map((h) => (
            <HabitRow key={h.id} habit={h} />
          ))}
          <QuickHabit group={group} />
        </>
      )}
    </section>
  );
}

export function Habits({ full = false }: { full?: boolean }) {
  const habits = useHub((s) => s.data.habits) ?? empty;
  const groups = useHub((s) => s.data.habitGroups) ?? noGroups;
  // The existing App clock refreshes Tasks and the Home widget together.
  const now = new Date(),
    today = localDay(now);
  const stats = useMemo(
    () => dailyHabits(habits, groups, today),
    [habits, groups, today],
  );
  return (
    <div className={full ? "habit-page" : "habit-compact"}>
      {full && !!groups.length && (
        <Overview stats={stats} count={groups.length} />
      )}
      {!groups.length ? (
        <section className={full ? "habit-start card" : "habit-start"}>
          {full && (
            <>
              <span className="habit-symbol">
                <Layers size={28} />
              </span>
              <h2>Create your first habit group</h2>
            </>
          )}
          <p>
            Give your routine a name and check it off once a day. Add a time
            window if you like.
          </p>
          <NewGroup />
        </section>
      ) : (
        <div className="habit-groups">
          {stats.sections.map((section) => (
            <GroupCard
              key={section.group.id}
              section={section}
              time={nowTime(now)}
              full={full}
            />
          ))}
        </div>
      )}
      {full && !!stats.ungrouped.length && (
        <section className="loose-habits card" aria-label="Ungrouped habits">
          <h3>Ungrouped habits</h3>
          <p>
            {groups.length
              ? "Drag a habit into a group or use the pencil to move it."
              : "Create a group to include these habits and keep your past check-ins."}
          </p>
          {stats.ungrouped.map((h) => (
            <HabitRow key={h.id} habit={h} />
          ))}
        </section>
      )}
      {!full && !!groups.length && (
        <button
          className="secondary"
          onClick={() => modal({ kind: "habitGroup" })}
        >
          <Plus /> New group
        </button>
      )}
    </div>
  );
}
export function HabitDialog({ id }: { id?: string }) {
  const groups = sortedGroups(data().habitGroups);
  const habit = data().habits?.find((h) => h.id === id);
  const [name, setName] = useState(habit?.name ?? "");
  const [groupId, setGroup] = useState(() => {
    const time = nowTime(new Date());
    return (
      groups.find((g) => (habit ? g.id === habit.groupId : inWindow(g, time)))
        ?.id ?? (habit ? "" : (groups[0]?.id ?? ""))
    );
  });
  function remove() {
    if (!habit) return;
    modal({
      kind: "confirm",
      title: "Remove habit?",
      text: "Remove " + habit.name + " and its history?",
      label: "Remove",
      action: () =>
        update({ habits: data().habits?.filter((h) => h.id !== habit.id) }),
    });
  }
  return (
    <Dialog title={habit ? "Edit habit" : "New habit"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          if (habit)
            update({
              habits: data().habits?.map((h) =>
                h.id === habit.id
                  ? { ...h, name: name.trim(), groupId: groupId || undefined }
                  : h,
              ),
            });
          else addHabit(name, groupId);
          modal(null);
        }}
      >
        <Field label="Habit name">
          <input
            autoFocus
            maxLength={80}
            required
            value={name}
            placeholder="Read for 15 minutes"
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Group">
          <select value={groupId} onChange={(e) => setGroup(e.target.value)}>
            {habit && <option value="">Ungrouped</option>}
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} · {timeRange(g)}
              </option>
            ))}
          </select>
        </Field>
        <div className="row justify-end">
          {habit && (
            <Icon
              className="danger mr-auto"
              icon={Trash2}
              label={"Remove " + habit.name}
              onClick={remove}
            />
          )}
          <button
            type="button"
            className="secondary"
            onClick={() => modal(null)}
          >
            Cancel
          </button>
          <button className="primary" disabled={!name.trim()}>
            {habit ? "Save changes" : "Add habit"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function GroupDialog({ id }: { id?: string }) {
  const groups = data().habitGroups ?? [];
  const group = groups.find((g) => g.id === id);
  const [name, setName] = useState(group?.name ?? "");
  const [timed, setTimed] = useState(!!group?.from);
  const [from, setFrom] = useState(group?.from ?? "04:00");
  const [until, setUntil] = useState(group?.until ?? "06:00");
  const [names, setNames] = useState("");
  const [include, setInclude] = useState(!group && !groups.length);
  const unassigned = (data().habits ?? []).filter(
    (h) => !groups.some((g) => g.id === h.groupId),
  );
  const normalized = name.trim().toLowerCase();
  const duplicate = groups.some(
    (g) => g.id !== id && g.name.toLowerCase() === normalized,
  );
  const rows = names
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const error = duplicate
    ? "Choose a different group name."
    : timed && from && from === until
      ? "Choose different start and end times."
      : rows.some((s) => s.length > 80)
        ? "Keep each habit to 80 characters or fewer."
        : "";
  const valid = !!normalized && (!timed || (!!from && !!until)) && !error;
  function remove() {
    if (!group) return;
    modal({
      kind: "confirm",
      title: "Remove group?",
      text:
        "Remove " +
        group.name +
        " and its group streak? Its habits and their earlier history will remain under Ungrouped habits.",
      label: "Remove group",
      action: () =>
        update(
          removeGroup(data().habitGroups ?? [], data().habits ?? [], group.id),
        ),
    });
  }
  return (
    <Dialog title={group ? "Edit group" : "New group"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          const next = {
            id: group?.id ?? crypto.randomUUID(),
            name: name.trim(),
            from: timed ? from : undefined,
            until: timed ? until : undefined,
            dates: group?.dates ?? (include ? commonDates(unassigned) : []),
          };
          const habits = (data().habits ?? []).map((h) =>
            include && unassigned.includes(h) ? { ...h, groupId: next.id } : h,
          );
          for (const title of rows)
            habits.push({
              id: crypto.randomUUID(),
              name: title,
              groupId: next.id,
              dates: [],
            });
          update({
            habitGroups: group
              ? groups.map((g) => (g.id === group.id ? next : g))
              : [...groups, next],
            habits,
          });
          modal(null);
        }}
      >
        <Field label="Group name">
          <input
            autoFocus
            required
            maxLength={40}
            value={name}
            placeholder="Before work"
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        {!group && (
          <Field label="Habits · one per line (optional)">
            <textarea
              rows={3}
              placeholder={"Drink water\nStretch\nPlan the day"}
              value={names}
              onChange={(e) => setNames(e.target.value)}
            />
          </Field>
        )}
        {!!unassigned.length && (
          <Switch
            label={"Include ungrouped habits (" + unassigned.length + ")"}
            value={include}
            onChange={setInclude}
          />
        )}
        <Switch label="Set a time window" value={timed} onChange={setTimed} />
        {timed && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Starts">
              <input
                type="time"
                required
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </Field>
            <Field label="Ends">
              <input
                type="time"
                required
                value={until}
                onChange={(e) => setUntil(e.target.value)}
              />
            </Field>
          </div>
        )}
        {error ? (
          <p role="alert" className="error">
            {error}
          </p>
        ) : (
          <p>
            {timed && from && until && from > until && "Ends the next day. "}One
            check-in completes the whole group for the day. You can undo it
            until midnight.
          </p>
        )}
        <div className="row justify-end">
          {group && (
            <Icon
              className="danger mr-auto"
              icon={Trash2}
              label={"Remove group " + group.name}
              onClick={remove}
            />
          )}
          <button
            type="button"
            className="secondary"
            onClick={() => modal(null)}
          >
            Cancel
          </button>
          <button className="primary" disabled={!valid}>
            {group ? "Save changes" : "Create group"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
