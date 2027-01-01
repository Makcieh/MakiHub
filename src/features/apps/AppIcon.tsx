import { useRef, useState, useEffect } from "react";
import { windowsIcon } from "../../lib/desktop";
import type { QuickApp } from "../../lib/model";
import { useHub } from "../../stores/hub";
import "./appIcon.css";

export function AppIcon({ app }: { app: QuickApp }) {
  const holder = useRef<HTMLSpanElement>(null);
  const [src, set] = useState("");
  const { kind, target, name } = app;
  const scan = useHub((s) => s.lastScan?.at ?? 0);
  // A large Start menu should only read icons for rows the user can see.
  useEffect(() => {
    let active = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || !active) return;
      observer.disconnect();
      windowsIcon(scan, kind, target).then((icon) => {
        if (active) set(icon);
      });
    });
    observer.observe(holder.current!);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [kind, target, scan]);
  return (
    <span className="app-glyph" ref={holder} aria-hidden="true">
      {src ? (
        <img src={src} alt="" onError={() => set("")} />
      ) : (
        <b>{Array.from(name)[0].toUpperCase()}</b>
      )}
    </span>
  );
}
