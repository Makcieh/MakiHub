import { useEffect, useState } from "react";
import { create } from "zustand";
import { Play, Pause, Check, RotateCcw } from "lucide-react";
import { Icon, Switch } from "../../components/ui";
import { time } from "../../components/MiniPlayer";
import {
  data,
  go,
  modal,
  notify,
  prefs,
  reminder,
  silence,
  update,
  useHub,
} from "../../stores/hub";
import { playList } from "../../stores/player";
import { desktop, native } from "../../lib/desktop";
import { localDay } from "../../lib/plan";

export const useFocus = create(() => ({
  end: 0,
  left: 0,
  length: 0,
  rest: false,
  task: "",
  count: 0,
  project: "",
  title: "",
  list: "",
  code: false,
}));
const set = useFocus.setState;
export function prepareFocus(id: string) {
  const t = useFocus.getState();
  if (!t.length) {
    const project = data().projects.find(
      (p) => p.id === data().tasks.find((x) => x.id === id)?.projectId,
    );
    set({
      task: id,
      list: project?.playlist ?? data().prefs.focusList ?? "",
      code: false,
      rest: false,
    });
  } else if (t.task !== id)
    notify("Finish the current session before changing tasks.");
  modal({ kind: "timer" });
}
function remaining() {
  const t = useFocus.getState();
  return t.end ? Math.max(0, Math.ceil((t.end - Date.now()) / 1000)) : t.left;
}
function finish(auto = false) {
  const t = useFocus.getState();
  if (!t.length) return;
  const seconds = t.length - remaining();
  if (!t.rest && seconds > 0) {
    update({
      sessions: [
        {
          day: localDay(),
          title: t.title,
          task: t.task,
          projectId: t.project || undefined,
          seconds,
        },
        ...(data().sessions ?? []),
      ].slice(0, 5000),
    });
  }
  silence(false);
  set({
    end: 0,
    left: 0,
    length: 0,
    rest: !t.rest && auto,
    count: t.count + Number(!t.rest && seconds > 0),
  });
  if (auto)
    reminder(
      t.rest
        ? "Break finished · Ready to focus?"
        : "Focus complete · Take five minutes",
      true,
    );
  else notify("Session finished");
}
function start() {
  const t = useFocus.getState();
  if (t.end) {
    set({ left: remaining(), end: 0 });
    silence(false);
    return;
  }
  if (t.length) {
    silence(!t.rest && data().prefs.quiet !== false);
    set({ end: Date.now() + t.left * 1000 });
    return;
  }
  const length = t.rest ? 300 : (data().prefs.focusLength ?? 25) * 60;
  const task = data().tasks.find((x) => x.id === t.task);
  set({
    length,
    left: length,
    end: Date.now() + length * 1000,
    project: task?.projectId ?? "",
    title: task?.title ?? "Free focus",
  });
  if (t.rest) return;
  silence(data().prefs.quiet !== false);
  const list = data().playlists.find((x) => x.id === (t.list || ""));
  if (list) playList(list);
  if (t.code && task?.projectId)
    void native("workspace", { project: task.projectId, action: "code" })
      .then((r) => {
        if (!r) notify("Link a folder in the project workspace first.");
      })
      .catch(notify);
  go("Home");
}
export function useTick() {
  const end = useFocus((s) => s.end);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!end) return;
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [end]);
  return remaining();
}
export function TimerStatus() {
  const t = useFocus();
  const seconds = useTick();
  useEffect(() => {
    if (t.end && seconds === 0 && useFocus.getState().end === t.end)
      finish(true);
  }, [t.end, seconds]);
  return t.length ? (
    <button className="row timer-chip" onClick={() => modal({ kind: "timer" })}>
      {t.rest ? "Break" : t.end ? "Focus" : "Paused"} · {time(seconds)}
    </button>
  ) : null;
}
export function Pomodoro() {
  const t = useFocus();
  const { tasks, prefs: p, projects, playlists } = useHub((s) => s.data);
  const seconds = useTick();
  const minutes = p.focusLength ?? 25;
  const project = tasks.find((x) => x.id === t.task)?.projectId;
  const running = !!t.length;
  return (
    <div className="pomodoro studio-timer">
      {!running ? (
        <div className="segmented">
          {["Focus", "Break"].map((v, i) => (
            <button
              key={v}
              className={t.rest === !!i ? "selected" : ""}
              onClick={() => set({ rest: !!i })}
            >
              {v}
            </button>
          ))}
        </div>
      ) : (
        <h3>{t.rest ? "Take a break" : t.title}</h3>
      )}
      <strong>{time(running ? seconds : t.rest ? 300 : minutes * 60)}</strong>
      {running && (
        <progress
          aria-label="Time elapsed"
          max={t.length}
          value={t.length - seconds}
        />
      )}
      {!running && !t.rest && (
        <>
          <div className="row flex-wrap">
            {[25, 45, 60, 90].map((m) => (
              <button
                key={m}
                className={minutes === m ? "primary" : "secondary"}
                onClick={() => prefs({ focusLength: m })}
              >
                {m}m
              </button>
            ))}
          </div>
          <select
            aria-label="Focus task"
            value={t.task}
            onChange={(e) => {
              const id = e.target.value;
              const project = projects.find(
                (p) => p.id === tasks.find((t) => t.id === id)?.projectId,
              );
              set({
                task: id,
                list: project?.playlist ?? p.focusList ?? "",
                code: false,
              });
            }}
          >
            <option value="">Free focus</option>
            {tasks.map((task) => (
              <option key={task.id} value={task.id}>
                {task.title}
              </option>
            ))}
          </select>
          <select
            aria-label="Focus playlist"
            value={t.list}
            onChange={(e) => {
              set({ list: e.target.value });
              prefs({ focusList: e.target.value || undefined });
            }}
          >
            <option value="">Keep current audio</option>
            {playlists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          {desktop && project && (
            <Switch
              label="Open linked folder in VS Code"
              value={t.code}
              onChange={(code) => set({ code })}
            />
          )}
          <Switch
            label="Quiet reminders"
            value={p.quiet !== false}
            onChange={(quiet) => prefs({ quiet })}
          />
        </>
      )}
      <div className="row between flex-wrap">
        <button className="primary" onClick={start}>
          {t.end ? <Pause /> : <Play />}
          {t.end ? "Pause" : running ? "Resume" : "Start"}
        </button>
        {running ? (
          <>
            <button className="secondary" onClick={() => finish()}>
              <Check size={14} />
              Finish
            </button>
            <Icon
              label="Discard session"
              icon={RotateCcw}
              onClick={() => {
                silence(false);
                set({ length: 0, left: 0, end: 0 });
              }}
            />
          </>
        ) : (
          <small>{t.count} finished</small>
        )}
      </div>
    </div>
  );
}
