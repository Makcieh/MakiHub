import { useEffect, useRef, useState } from "react";
import {
  ChevronRight,
  ListMusic,
  Maximize2,
  Moon,
  Music2,
  Plus,
} from "lucide-react";
import {
  Controls,
  Like,
  Range,
  time,
  Volume,
} from "../../components/MiniPlayer";
import { Dialog, Icon } from "../../components/ui";
import type { Track } from "../../lib/model";
import { nextIndex } from "../../lib/playback";
import { go, modal, useHub } from "../../stores/hub";
import {
  play,
  seek,
  sleepTimer,
  thumbnail,
  usePlayer,
} from "../../stores/player";
import { addSong, TrackRows } from "../music/Music";
import "./homePlayer.css";
import { Deck, Skins } from "../music/Deck";

function SleepTimer() {
  const deadline = usePlayer((s) => s.sleepUntil);
  const [now, tick] = useState(Date.now);
  const [open, show] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!deadline) return;
    tick(Date.now());
    const id = window.setInterval(() => tick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [deadline]);
  function close() {
    show(false);
    trigger.current?.focus();
  }
  return (
    <div
      className="sleep-timer"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
    >
      <button
        ref={trigger}
        className={"row sleep-toggle" + (deadline ? " running" : "")}
        aria-label="Sleep timer"
        title="Sleep timer"
        aria-expanded={open}
        onClick={() => show(!open)}
      >
        <Moon size={16} />
        {!!deadline && time(Math.max(0, Math.ceil((deadline - now) / 1000)))}
      </button>
      {open && (
        <div
          className="sleep-options"
          role="group"
          aria-label="Pause playback after"
        >
          <b>Sleep timer</b>
          {deadline ? (
            <button
              onClick={() => {
                sleepTimer(0);
                close();
              }}
            >
              Cancel timer
            </button>
          ) : (
            <span>Pause after</span>
          )}
          <div className="row">
            {[5, 15, 30, 45, 60].map((m) => (
              <button
                key={m}
                aria-label={m + " minutes"}
                onClick={() => {
                  tick(Date.now());
                  sleepTimer(m);
                  close();
                }}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function PlaybackStatus() {
  const playing = usePlayer((s) => s.playing);
  const loading = usePlayer((s) => s.loading);
  return (
    <span className="row playback-status">
      <span
        className={"mix-bars" + (playing ? " moving" : "")}
        aria-hidden="true"
      >
        <i />
        <i />
        <i />
        <i />
        <i />
      </span>
      {playing ? "Playing" : loading ? "Loading" : "Paused"}
    </span>
  );
}

export function Progress() {
  const { duration, elapsed } = usePlayer();
  return (
    <div className="row timeline">
      <small>{time(elapsed)}</small>
      <Range label="Seek" value={elapsed} max={duration} change={seek} />
      <small>
        {duration ? "−" + time(Math.max(0, duration - elapsed)) : "–:––"}
      </small>
    </div>
  );
}

function UpNext() {
  const library = useHub((s) => s.data);
  const target = usePlayer((s) => nextIndex(library, s));
  const [failed, fail] = useState("");
  if (target === null)
    return (
      <button className="row up-next add-next" onClick={addSong}>
        <Plus size={15} /> Add a track to the queue
      </button>
    );
  const track = library.queue[target];
  const label = target === library.index ? "On repeat" : "Up next";
  return (
    <button
      className="row up-next"
      title={"Play " + track.title + " · " + track.artist}
      onClick={() => play(library.queue, target)}
    >
      <span className="next-thumb">
        {failed === track.video ? (
          <Music2 size={17} />
        ) : (
          <img
            alt=""
            src={thumbnail(track)}
            onError={() => fail(track.video)}
          />
        )}
      </span>
      <span className="flex-1 min-w-0 text-left">
        <small>{label}</small>
        <span className="truncate block">
          <b>{track.title}</b>
          {track.artist && <span> · {track.artist}</span>}
        </span>
      </span>
      <ChevronRight size={16} />
    </button>
  );
}

function Artwork({ track }: { track: Track }) {
  const skin = useHub((s) => s.data.prefs.skin ?? "Vinyl");
  const [quality, setQuality] = useState<"large" | "standard" | "missing">(
    "large",
  );
  const label = track.artist ? track.title + " — " + track.artist : track.title;
  const src =
    quality === "large" && !track.video.startsWith("local:")
      ? "https://i.ytimg.com/vi/" + track.video + "/maxresdefault.jpg"
      : thumbnail(track);
  function fallback() {
    setQuality(quality === "large" ? "standard" : "missing");
  }
  return (
    <>
      {quality !== "missing" && <img className="mix-glow" src={src} alt="" />}
      <button
        className="mix-cover"
        title={label}
        aria-label={"Open Music · " + label}
        onClick={() => go("Music")}
      >
        {skin !== "Classic" ? (
          <Deck track={track} />
        ) : quality === "missing" ? (
          <Music2 className="mix-placeholder" size={46} />
        ) : (
          <img
            key={quality}
            src={src}
            alt=""
            onError={fallback}
            onLoad={(e) => {
              if (e.currentTarget.naturalWidth <= 120) fallback();
            }}
          />
        )}
        <span className="mix-caption">
          <strong>{track.title}</strong>
          {track.artist && <small className="truncate">{track.artist}</small>}
        </span>
      </button>
    </>
  );
}

export function HomePlayer({
  track,
  expanded = false,
}: {
  track: Track;
  expanded?: boolean;
}) {
  return (
    <div className={"card mix has-track" + (expanded ? " immersive" : "")}>
      <Artwork key={track.video} track={track} />
      <div className="row mix-tools">
        <PlaybackStatus />
        <SleepTimer />
        <Like track={track} />
        {!expanded && (
          <Icon
            label="Expand player"
            icon={Maximize2}
            size={16}
            onClick={() => modal({ kind: "expanded" })}
          />
        )}
      </div>
      <Progress />
      <div className="mix-transport">
        <div className="mix-volume">
          <Volume />
        </div>
        <Controls />
        <Icon
          label="Quick queue"
          icon={ListMusic}
          size={19}
          onClick={() => modal({ kind: "queue" })}
        />
      </div>
      <UpNext />
    </div>
  );
}

export function PlayerDialog({ expanded }: { expanded: boolean }) {
  const { queue, index } = useHub((s) => s.data);
  const track = queue[index];
  useEffect(() => {
    if (!track) modal(null);
  }, [track]);
  if (!track) return null;
  return (
    <Dialog title={expanded ? "Now playing" : "Quick queue"} wide>
      {expanded ? (
        <>
          <Skins />
          <HomePlayer expanded track={track} />
        </>
      ) : (
        <>
          <div className="quick-tracks">
            <TrackRows tracks={queue} queue />
          </div>
          <div className="row between">
            <button className="secondary" onClick={addSong}>
              <Plus />
              Add music
            </button>
            <button
              className="secondary"
              onClick={() => modal({ kind: "expanded" })}
            >
              <Maximize2 />
              Expand player
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
