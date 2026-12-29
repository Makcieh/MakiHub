import {
  Heart,
  Music2,
  Shuffle,
  Repeat,
  Repeat1,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  ListMusic,
  LoaderCircle,
} from "lucide-react";
import { go, prefs, useHub } from "../stores/hub";
import {
  usePlayer,
  toggle,
  next,
  volume,
  seek,
  like,
  thumbnail,
} from "../stores/player";
import { Icon } from "./ui";
import type { Track } from "../lib/model";
export const time = (v: number) =>
  Math.floor(v / 60) + ":" + String(Math.floor(v % 60)).padStart(2, "0");
export function Art({ track }: { track?: Track }) {
  return (
    <div className="art">
      {track ? <img alt="" src={thumbnail(track)} /> : <Music2 size={21} />}
    </div>
  );
}
export function Like({ track }: { track: Track }) {
  const liked = useHub((s) =>
    s.data.liked.some((t) => t.video === track.video),
  );
  return (
    <Icon
      icon={Heart}
      label={liked ? "Unlike" : "Like"}
      aria-pressed={liked}
      className={liked ? "on filled" : ""}
      onClick={() => like(track)}
    />
  );
}
export function Controls() {
  const { playing, loading } = usePlayer();
  const {
    queue,
    prefs: { shuffle, repeat },
  } = useHub((s) => s.data);
  return (
    <div className="row controls">
      <Icon
        icon={Shuffle}
        label="Shuffle"
        className={shuffle ? "on" : ""}
        onClick={() => prefs({ shuffle: !shuffle })}
      />
      <Icon
        icon={SkipBack}
        label="Previous"
        className="filled"
        disabled={!queue.length}
        onClick={() => next(-1)}
      />
      <Icon
        size={19}
        icon={loading ? LoaderCircle : playing ? Pause : Play}
        label={playing ? "Pause" : "Play"}
        className={"play " + (loading ? "spin" : "filled")}
        onClick={toggle}
      />
      <Icon
        icon={SkipForward}
        label="Next"
        className="filled"
        disabled={!queue.length}
        onClick={() => next()}
      />
      <Icon
        icon={repeat === "track" ? Repeat1 : Repeat}
        label={"Repeat: " + repeat}
        className={repeat === "off" ? "" : "on"}
        onClick={() =>
          prefs({
            repeat:
              repeat === "off" ? "track" : repeat === "track" ? "queue" : "off",
          })
        }
      />
    </div>
  );
}
export function Range({
  value,
  max,
  label,
  change,
}: {
  value: number;
  max: number;
  label: string;
  change: (v: number) => void;
}) {
  const fill = Math.min(100, (value / (max || 1)) * 100) + "%";
  return (
    <input
      type="range"
      min={0}
      max={max || 1}
      step={1}
      aria-label={label}
      disabled={!max}
      value={Math.round(value)}
      style={{
        background:
          "linear-gradient(to right,var(--accent) " +
          fill +
          ",var(--track) " +
          fill +
          ")",
      }}
      onChange={(e) => change(e.target.valueAsNumber)}
    />
  );
}
export function Volume() {
  const { muted, volume: level } = useHub((s) => s.data.prefs);
  return (
    <>
      <Icon
        icon={muted || !level ? VolumeX : Volume2}
        label={muted ? "Unmute" : "Mute"}
        onClick={() => volume(level, !muted)}
      />
      <Range
        value={muted ? 0 : level}
        max={100}
        label="Volume"
        change={(v) => volume(v, false)}
      />
    </>
  );
}
export function MiniPlayer() {
  const { queue, index } = useHub((s) => s.data);
  const { duration, elapsed } = usePlayer();
  const track = queue[index];
  return (
    <footer className="card dock">
      <div className="row min-w-0">
        <button
          className="row min-w-0 text-left"
          title="Open Music"
          onClick={() => go("Music")}
        >
          <Art track={track} />
          <span className="min-w-0">
            <b className="block truncate">
              {track?.title || "Nothing playing"}
            </b>
            <small className="block truncate">
              {track?.artist || "Choose a track"}
            </small>
          </span>
        </button>
        {track && <Like track={track} />}
      </div>
      <div>
        <Controls />
        <div className="row timeline">
          <small>{time(elapsed)}</small>
          <Range value={elapsed} max={duration} change={seek} label="Seek" />
          <small>{time(duration)}</small>
        </div>
      </div>
      <div className="row justify-end">
        <Icon label="Queue" icon={ListMusic} onClick={() => go("Music")} />
        <span className="divider" />
        <Volume />
      </div>
    </footer>
  );
}
