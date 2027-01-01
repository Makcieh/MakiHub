import { useSyncExternalStore } from "react";
import type { AmbientPreferences } from "../../lib/model";
import { useHub } from "../../stores/hub";

export type ReturnAnimation = AmbientPreferences["returnAnimation"];

const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
function listen(update: () => void) {
  motion.addEventListener("change", update);
  return () => motion.removeEventListener("change", update);
}
export function useReducedMotion() {
  const system = useSyncExternalStore(listen, () => motion.matches);
  const app = useHub((s) => s.data.prefs.reduceMotion);
  return system || !!app;
}

// The sample and the live window use the same four surfaces in reading order.
export function animateReturn(
  root: HTMLElement,
  name: ReturnAnimation,
  preview = false,
) {
  if (name === "None") return;
  const parts = root.querySelectorAll<HTMLElement>(
    preview ? ":scope > *" : ":scope > :is(.titlebar, .rail, main, .dock)",
  );
  const shift = preview ? 16 : 44;
  const animations = Array.from(parts, (part, i) => {
    let frames: Keyframe[];
    const timing: KeyframeAnimationOptions = {
      duration: 420,
      easing: "cubic-bezier(.18,.8,.22,1)",
      fill: "backwards",
    };
    switch (name) {
      case "Fade":
        frames = [{ opacity: 0 }, { opacity: 1 }];
        timing.duration = 400;
        timing.easing = "ease-out";
        break;
      case "Slide up":
        frames = [
          { transform: `translateY(${shift}px)`, opacity: 0 },
          { transform: "none", opacity: 1 },
        ];
        break;
      case "Zoom":
        frames = [
          { transform: "scale(.83)", opacity: 0 },
          { transform: "none", opacity: 1 },
        ];
        break;
      case "Edges": {
        const from = [
          `0 -${shift}px`,
          `-${shift}px 0`,
          `${shift}px 0`,
          `0 ${shift}px`,
        ];
        frames = [
          { translate: from[i], opacity: 0 },
          { translate: "0 0", opacity: 1 },
        ];
        break;
      }
      case "Cascade":
        timing.delay = i * 65;
        timing.duration = 330;
        frames = [
          { transform: `translateY(${-shift / 2}px)`, opacity: 0 },
          { transform: "none", opacity: 1 },
        ];
        break;
      case "Wipe":
        frames = [
          { clipPath: "inset(0 100% 0 0)" },
          { clipPath: "inset(0 0% 0 0)" },
        ];
        timing.easing = "cubic-bezier(.45,0,.15,1)";
        break;
      case "Bounce":
        frames = [
          { transform: `translateY(${shift}px)`, opacity: 0 },
          {
            transform: `translateY(${-shift * 0.2}px)`,
            opacity: 1,
            offset: 0.55,
          },
          { transform: `translateY(${shift * 0.08}px)`, offset: 0.8 },
          { transform: "none", opacity: 1 },
        ];
        timing.duration = 560;
        timing.easing = "ease-out";
        break;
    }
    return part.animate(frames, timing);
  });
  return () => animations.forEach((animation) => animation.cancel());
}
