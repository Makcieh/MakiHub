import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Disc3, GalleryVertical, CassetteTape, AudioLines } from "lucide-react";
import { prefs, useHub } from "../../stores/hub";
import { thumbnail, usePlayer } from "../../stores/player";
import type { Track } from "../../lib/model";

const skins = {
  Classic: AudioLines,
  Vinyl: Disc3,
  Poster: GalleryVertical,
  Cassette: CassetteTape,
};
export function Skins() {
  const skin = useHub((s) => s.data.prefs.skin ?? "Vinyl");
  return (
    <div className="skin-picker" role="group" aria-label="Player style">
      {Object.entries(skins).map(([name, Icon]) => (
        <button
          key={name}
          type="button"
          aria-pressed={skin === name}
          onClick={() => prefs({ skin: name as keyof typeof skins })}
        >
          <Icon size={14} />
          {name}
        </button>
      ))}
    </div>
  );
}
export function Deck({ track }: { track?: Track }) {
  const skin = useHub((s) => s.data.prefs.skin ?? "Vinyl");
  const motion = useHub((s) => !s.data.prefs.reduceMotion);
  const playing = usePlayer((s) => s.playing);
  const host = useRef<HTMLDivElement>(null);
  const [active, show] = useState(false);
  useEffect(() => {
    const el = host.current;
    if (!el || !motion || !playing) {
      show(false);
      return;
    }
    let onScreen = false;
    const check = () => show(onScreen && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      check();
    });
    observer.observe(el);
    document.addEventListener("visibilitychange", check);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", check);
    };
  }, [playing, motion]);
  const art = track ? thumbnail(track) : undefined;
  const hue = track
    ? Array.from(track.video).reduce(
        (a, v) => (a * 31 + v.charCodeAt(0)) % 360,
        0,
      )
    : 262;
  const title = track?.title || "Side A";
  const artist = track?.artist || "MakiHub";
  return (
    <div
      ref={host}
      className={"deck deck-" + skin}
      data-spin={active && playing}
      aria-hidden="true"
      style={
        {
          "--hue": hue,
          "--cover": art ? 'url("' + art + '")' : "none",
        } as CSSProperties
      }
    >
      <div className="deck-glow" />
      {skin === "Vinyl" ? (
        <>
          <div className="plinth">
            <div className="platter">
              <div className="record-vinyl">
                <div className="label-art" />
                <i />
              </div>
            </div>
            <div className="pivot">
              <div className="tonearm" />
            </div>
            <div className="switch-light" />
            <span className="rpm">33 ⅓</span>
          </div>
        </>
      ) : skin === "Cassette" ? (
        <div className="tape">
          <div className="paper">
            <div className="tape-title">
              <b>A</b>
              <strong className="truncate">{title}</strong>
            </div>
            <div className="tape-window">
              <i />
              <em />
              <i />
            </div>
            <div className="tape-brand">
              STEREO <span>C • 60</span>
            </div>
          </div>
          <div className="tape-bottom">
            <i />
            <i />
          </div>
        </div>
      ) : skin === "Poster" ? (
        <div className="print">
          <div className="print-art" />
          <div className="print-copy">
            <small className="truncate">{artist}</small>
            <strong>{title}</strong>
          </div>
          <i />
        </div>
      ) : (
        <div className="plain-sleeve">{!track && <AudioLines size={54} />}</div>
      )}
    </div>
  );
}
