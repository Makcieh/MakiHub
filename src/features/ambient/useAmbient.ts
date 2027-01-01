import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { AmbientPreferences } from "../../lib/model";
import { animateReturn, useReducedMotion } from "./returnAnimation";

const request = "makihub:ambient";
export const previewAmbient = () => window.dispatchEvent(new Event(request));

export function ambientInfo(p: AmbientPreferences) {
  const pure = p.style === "Pure";
  return {
    clock:
      !pure &&
      (p.clock ?? (p.style === "Minimal" || p.style === "Productivity")),
    music: !pure && (p.music ?? (p.style === "Minimal" || p.style === "Music")),
    weather: !pure && !!p.weather,
  };
}

function busy() {
  const field = document.activeElement;
  return (
    document.hidden ||
    document.fullscreenElement ||
    document.querySelector("dialog[open]") ||
    (field instanceof HTMLElement &&
      (field.isContentEditable ||
        field.matches(
          'textarea, input:not([type="range"]):not([type="checkbox"]), iframe',
        )))
  );
}

// All input tracking stays inside MakiHub. The idle timer sleeps until the
// earliest possible deadline, even during continuous pointer movement.
export function useAmbient(
  p: AmbientPreferences,
  blocked: boolean,
  watching: boolean,
) {
  const [show, setShow] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  const wakeKey = useRef("");
  const active = show && !blocked;
  const shell = useRef<HTMLDivElement>(null);
  const wasActive = useRef(false);
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    const waking = wasActive.current && !active;
    wasActive.current = active;
    // Fade uses the existing CSS transition, which can reverse a partial fade.
    if (!waking || blocked || hidden || reduced || p.returnAnimation === "Fade")
      return;
    return animateReturn(shell.current!, p.returnAnimation);
  }, [active, blocked, hidden, reduced, p.returnAnimation]);
  useEffect(() => {
    if (blocked) setShow(false);
    function start() {
      if (!blocked && !busy()) setShow(true);
    }
    function key(e: KeyboardEvent) {
      if (e.repeat && e.code === wakeKey.current) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (!e.repeat) wakeKey.current = "";
      if (active) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat && !["Control", "Alt", "Shift", "Meta"].includes(e.key)) {
          wakeKey.current = e.code;
          setShow(false);
        }
      } else if (
        e.ctrlKey &&
        e.shiftKey &&
        !e.altKey &&
        !e.metaKey &&
        e.code === "KeyA" &&
        !blocked
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) start();
      }
    }
    window.addEventListener("keydown", key, true);
    window.addEventListener(request, start);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener(request, start);
    };
  }, [active, blocked]);

  useEffect(() => {
    if (!p.enabled || active || blocked || watching || hidden) return;
    const wait = p.seconds * 1000;
    let last = Date.now();
    let timer: number;
    let held = false;
    function activity(event: Event) {
      last = Date.now();
      if (event.type === "pointerdown") held = true;
      if (
        event.type === "pointerup" ||
        event.type === "pointercancel" ||
        (event.type === "blur" && event.target === window)
      )
        held = false;
    }
    function check() {
      if (document.hidden) return;
      const left = last + wait - Date.now();
      if (left > 0) timer = window.setTimeout(check, left);
      else if (held || busy()) restart();
      else setShow(true);
    }
    function restart() {
      window.clearTimeout(timer);
      last = Date.now();
      if (!document.hidden) timer = window.setTimeout(check, wait);
    }
    const events = [
      "pointerdown",
      "pointerup",
      "pointercancel",
      "pointermove",
      "keydown",
      "wheel",
      "input",
      "scroll",
      "focusin",
      "blur",
    ];
    for (const name of events)
      window.addEventListener(name, activity, { capture: true, passive: true });
    restart();
    return () => {
      window.clearTimeout(timer);
      for (const name of events)
        window.removeEventListener(name, activity, true);
    };
  }, [p.enabled, p.seconds, active, blocked, watching, hidden]);
  return { shell, active, hidden, dismiss: () => setShow(false) };
}
