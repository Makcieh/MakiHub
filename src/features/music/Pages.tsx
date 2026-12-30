import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Icon } from "../../components/ui";

// Use the remaining panel height, so zoom and window resizing change the
// number of rows. The renderer always gets the index in the entire list.
export function Pages<T>({
  items,
  children,
  active,
  tiles = false,
}: {
  items: T[];
  children: (item: T, index: number) => ReactNode;
  active?: number;
  tiles?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, resize] = useState({ height: 0, width: 0 });
  const [anchor, select] = useState(active ?? 0);
  useLayoutEffect(() => {
    select(active ?? 0);
  }, [active]);
  useLayoutEffect(() => {
    const el = box.current!;
    function measure() {
      const height = el.clientHeight,
        width = el.clientWidth;
      resize((prev) =>
        prev.height === height && prev.width === width
          ? prev
          : { height, width },
      );
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const columns = tiles ? Math.max(1, Math.floor(size.width / 124)) : 1;
  const tileHeight = Math.max(108, size.height - 36);
  const tileRows = Math.floor(tileHeight / 108);
  const row = tiles
    ? Math.min(150, Math.floor(tileHeight / tileRows))
    : size.height < 260
      ? 44
      : 52;
  const count = (height: number) =>
    Math.max(1, Math.floor(height / row)) * columns;
  const paged = items.length > count(size.height);
  const per = count(size.height - (paged ? 36 : 0));
  const pages = Math.max(1, Math.ceil(items.length / per));
  const current = Math.min(pages - 1, Math.floor(anchor / per));
  const start = current * per;
  return (
    <div ref={box} className={"music-pages" + (tiles ? " tile-pages" : "")}>
      <div
        className={tiles ? "artist-grid" : "page-list"}
        style={{
          gridTemplateColumns: "repeat(" + columns + ",minmax(0,1fr))",
          gridAutoRows: "minmax(0," + row + "px)",
        }}
      >
        {items
          .slice(start, start + per)
          .map((item, i) => children(item, start + i))}
      </div>
      {pages > 1 && (
        <div className="row between music-pager">
          <small>
            {start + 1}–{Math.min(start + per, items.length)} of {items.length}
          </small>
          <div className="row">
            <Icon
              icon={ChevronLeft}
              label="Previous page"
              disabled={!current}
              onClick={() => select(start - per)}
            />
            <span aria-live="polite">
              {current + 1} / {pages}
            </span>
            <Icon
              icon={ChevronRight}
              label="Next page"
              disabled={current + 1 === pages}
              onClick={() => select(start + per)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
