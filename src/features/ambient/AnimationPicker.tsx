import { useLayoutEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Blend,
  ChevronsUpDown,
  ChevronRight,
  Layers,
  Maximize2,
  Minimize2,
  PanelLeftOpen,
  RotateCcw,
  Slash,
} from "lucide-react";
import { Dialog } from "../../components/ui";
import { returnAnimations } from "../../lib/model";
import {
  animateReturn,
  useReducedMotion,
  type ReturnAnimation,
} from "./returnAnimation";
import "./animationPicker.css";

const icons = {
  Fade: Blend,
  "Slide up": ArrowUp,
  Zoom: Maximize2,
  Edges: Minimize2,
  Cascade: Layers,
  Wipe: PanelLeftOpen,
  Bounce: ChevronsUpDown,
  None: Slash,
};

function Sample({
  name,
  wallpaper,
}: {
  name: ReturnAnimation;
  wallpaper?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [play, replay] = useState(0);
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    if (!reduced) return animateReturn(ref.current!, name, true);
  }, [name, play, reduced]);

  return (
    <>
      <div
        className="motion-stage"
        style={
          wallpaper ? { backgroundImage: `url("${wallpaper}")` } : undefined
        }
      >
        <div ref={ref} className="motion-sample" aria-hidden="true">
          <div className="sample-header">
            <i />
            <i />
            <i />
          </div>
          <div className="sample-rail">
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="sample-content">
            <i />
            <i />
            <i />
          </div>
          <div className="sample-player">
            <i />
          </div>
        </div>
      </div>
      <div className="row between motion-caption">
        <small>
          {reduced
            ? "Reduce motion is on. The Hub will return instantly."
            : name === "None"
              ? "Show everything instantly."
              : "How the Hub returns from Ambient Mode"}
        </small>
        {!reduced && name !== "None" && (
          <button
            type="button"
            className="row selection-link"
            onClick={() => replay((n) => n + 1)}
          >
            <RotateCcw size={14} />
            Replay
          </button>
        )}
      </div>
    </>
  );
}

export function AnimationPicker({
  value,
  wallpaper,
  save,
}: {
  value: ReturnAnimation;
  wallpaper?: string;
  save: (choice: ReturnAnimation) => void;
}) {
  const [draft, choose] = useState<ReturnAnimation | null>(null);
  const Icon = icons[value];
  return (
    <>
      <div className="row between">
        Return animation
        <button
          type="button"
          className="secondary"
          aria-label={"Return animation, " + value}
          aria-haspopup="dialog"
          onClick={() => choose(value)}
        >
          <Icon />
          {value}
          <ChevronRight />
        </button>
      </div>
      {draft && (
        <Dialog title="Return animation" onDismiss={() => choose(null)}>
          <Sample name={draft} wallpaper={wallpaper} />
          <div
            role="group"
            aria-label="Animation options"
            className="motion-options"
          >
            {returnAnimations.map((name) => {
              const Glyph = icons[name];
              return (
                <button
                  type="button"
                  key={name}
                  aria-pressed={draft === name}
                  onClick={() => choose(name)}
                >
                  <Glyph size={19} />
                  {name}
                </button>
              );
            })}
          </div>
          <div className="row justify-end">
            <button
              type="button"
              className="secondary"
              onClick={() => choose(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                save(draft);
                choose(null);
              }}
            >
              Apply
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
