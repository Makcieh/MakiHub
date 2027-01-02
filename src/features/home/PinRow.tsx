import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type CSSProperties,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Icon } from "../../components/ui";
import "./pinnedApps.css";

// Only mount icons for the current page so hidden shortcuts don't load artwork.
export function PinRow<T>({
  kind,
  pins,
  children,
}: {
  kind: "games" | "apps";
  pins: T[];
  children: (pin: T) => ReactNode;
}) {
  const slots = useRef<HTMLElement>(null);
  const [capacity, setCapacity] = useState(1);
  const [page, setPage] = useState(0);
  useLayoutEffect(() => {
    const row = slots.current!;
    const measure = () => {
      const step = row.querySelector("button")!.offsetWidth;
      if (step) setCapacity(Math.max(1, Math.floor(row.clientWidth / step)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, []);
  const perPage = pins.length > capacity ? Math.max(1, capacity - 2) : capacity;
  const pages = Math.ceil(pins.length / perPage);
  const current = Math.min(page, pages - 1);
  const start = current * perPage;
  return (
    <section
      className={"home-pins pinned-" + kind}
      aria-label={"Pinned " + kind}
      ref={slots}
      style={{ "--pin-count": pins.length } as CSSProperties}
    >
      {pages > 1 && (
        <Icon
          label={"Previous pinned " + kind}
          icon={ChevronLeft}
          onClick={() => setPage((current + pages - 1) % pages)}
        />
      )}
      {pins.slice(start, start + perPage).map(children)}
      {pages > 1 && (
        <Icon
          label={"Next pinned " + kind}
          icon={ChevronRight}
          onClick={() => setPage((current + 1) % pages)}
        />
      )}
    </section>
  );
}
