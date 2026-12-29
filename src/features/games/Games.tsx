import { useState } from "react";
import {
  Gamepad2,
  Square,
  Target,
  CalendarDays,
  CalendarCheck,
  Library,
  LayoutGrid,
  List,
  Star,
  Play,
  Plus,
  Ellipsis,
  Pin,
  RefreshCw,
  Eye,
} from "lucide-react";
import { Heading, Icon, Empty, SearchBox } from "../../components/ui";
import {
  useGames,
  scanGames,
  controlGame,
  useSessions,
  modal,
  useHub,
  prefs,
  update,
  data,
} from "../../stores/hub";
import { Stats } from "./Stats";
import { backlog } from "../../lib/model";
import { ChartColumn, Shuffle, Info } from "lucide-react";
import { Schedule } from "./Planner";
import { gameAction } from "../../lib/playing";
import { planLabel, clockLabel } from "../../lib/plan";
import { useGameArtwork } from "./useGameArtwork";
import { type Game, platforms } from "../../lib/model";
export function GameCard({
  game: g,
  list = false,
  home = false,
}: {
  game: Game;
  list?: boolean;
  home?: boolean;
}) {
  const active = useSessions()(g);
  const { src: cover, icon, onError } = useGameArtwork(g);
  function patch(part: Partial<Game>) {
    update({
      games: data().games.map((x) => (x.id === g.id ? { ...x, ...part } : x)),
    });
  }
  return (
    <article
      onContextMenu={(e) => {
        e.preventDefault();
        modal({ kind: "details", game: g });
      }}
      className={"game " + (list ? "list " : "") + (home ? "home-game" : "")}
    >
      <button
        className={active ? "launch running" : "launch"}
        onClick={() => controlGame(g, active)}
        aria-label={gameAction(active) + " " + g.name}
        title={gameAction(active) + " " + g.name}
      >
        <div className={icon ? "cover game-icon" : "cover"}>
          {cover ? (
            <>
              {icon && !list && (
                <img
                  className="game-glow"
                  src={cover}
                  alt=""
                  aria-hidden="true"
                />
              )}
              <img
                className="game-image"
                src={cover}
                alt=""
                onError={onError}
              />
            </>
          ) : (
            <Gamepad2 size={list ? 24 : 58} />
          )}
          {active?.multiple ? (
            <span className="playing-chip">
              <Gamepad2 size={16} />
            </span>
          ) : active ? (
            <span className="stop-chip">
              <Square fill="currentColor" size={13} />
              {!list && "Stop"}
            </span>
          ) : (
            <span className="play-chip">
              <Play fill="currentColor" size={17} />
            </span>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="truncate">{g.name}</h3>
          <small title={g.source ? "Detected on this PC" : "Manually added"}>
            {active ? <span className="live-game">Playing</span> : g.platform}
            {list &&
              " · " +
                g.playCount +
                " launches · " +
                (g.lastPlayed
                  ? new Date(g.lastPlayed).toLocaleDateString()
                  : "Never played")}
          </small>
        </div>
      </button>
      {!home && (
        <>
          <div className="game-plan-tools row">
            <Icon
              icon={Info}
              label={"Details for " + g.name}
              onClick={() => modal({ kind: "details", game: g })}
            />
            <Icon
              label={g.focus ? "Remove from Focus" : "Add to Focus"}
              size={16}
              icon={Target}
              aria-pressed={!!g.focus}
              className={g.focus ? "on" : ""}
              onClick={() => patch({ focus: !g.focus })}
            />
            <Icon
              label={
                g.schedule
                  ? "Edit schedule · " +
                    planLabel(g.schedule) +
                    " · " +
                    clockLabel(g.schedule.time)
                  : "Schedule game"
              }
              size={16}
              icon={g.schedule ? CalendarCheck : CalendarDays}
              className={g.schedule ? "on" : ""}
              onClick={() => modal({ kind: "plan", gameId: g.id })}
            />
          </div>
          <div className="tools row">
            <Icon
              label="Pin to Home"
              className={g.pinned ? "on" : ""}
              icon={Pin}
              onClick={() => patch({ pinned: !g.pinned })}
            />
            <Icon
              label="Favorite"
              icon={Star}
              className={g.favorite ? "filled on" : ""}
              onClick={() => patch({ favorite: !g.favorite })}
            />
            <Icon
              label="Edit game"
              icon={Ellipsis}
              onClick={() => modal({ kind: "game", item: g })}
            />
          </div>
        </>
      )}
    </article>
  );
}
export const addGame = () => modal({ kind: "game" });
function ScanStatus() {
  const { lastScan, scanning, scanError } = useHub();
  if (scanning) return <small role="status">Checking installed games…</small>;
  if (scanError)
    return (
      <small className="error" role="status">
        {scanError}
      </small>
    );
  if (!lastScan) return null;
  const { at, count, added, returned, missing } = lastScan;
  const details = [
    count + " detected",
    added + " new",
    returned + " back",
    missing + " unavailable",
  ].join(" · ");
  return (
    <small role="status" className="scan-status" title={details}>
      Last scan{" "}
      {new Date(at).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
      })}{" "}
      · {count} detected{added > 0 ? " · " + added + " new" : ""}
      {returned > 0 ? " · " + returned + " back" : ""}
      {missing > 0 ? " · " + missing + " unavailable" : ""}
    </small>
  );
}

export function Games() {
  const games = useGames();
  const listView = useHub((s) => s.data.prefs.listView);
  const scanning = useHub((s) => s.scanning);
  const hidden = useHub((s) => s.data.games.filter((g) => g.hidden).length);
  const [query, search] = useState(""),
    [platform, filter] = useState("All platforms"),
    [fav, only] = useState(false),
    [sort, order] = useState("Recently played");
  const [wishes, wish] = useState(false);
  const [tab, setTab] = useState("All games");
  const [collection, setCollection] = useState(""),
    [status, setStatus] = useState(""),
    [pick, setPick] = useState<Game>();
  const collections = [
    ...new Set(games.map((g) => g.collection).filter(Boolean)),
  ];
  const focus = games.filter((g) => g.focus);
  const pool = tab === "Focus" ? focus : games;
  function selectTab(name: string) {
    wish(false);
    if (name === tab) return;
    setTab(name);
    search("");
    filter("All platforms");
    only(false);
    setCollection("");
    setStatus("");
    setPick(undefined);
  }
  const filtered = pool
    .filter(
      (g) =>
        g.name.toLowerCase().includes(query.toLowerCase()) &&
        (platform === "All platforms" || platform === g.platform) &&
        (!fav || g.favorite) &&
        (!wishes || g.wishlist) &&
        (!collection || g.collection === collection) &&
        (!status || g.status === status),
    )
    .sort((a, b) =>
      sort === "Recently played"
        ? b.lastPlayed - a.lastPlayed
        : sort === "Most played"
          ? b.playCount - a.playCount
          : a.name.localeCompare(b.name),
    );
  return (
    <>
      <Heading title="Games">
        <div className="row">
          <button
            className={wishes ? "primary" : "secondary"}
            onClick={() => {
              selectTab("All games");
              wish(!wishes);
            }}
          >
            Wishlist
          </button>
          {hidden > 0 && (
            <button
              className="secondary"
              onClick={() =>
                update({
                  games: data().games.map((g) =>
                    g.hidden ? { ...g, hidden: false } : g,
                  ),
                })
              }
            >
              <Eye />
              Restore hidden ({hidden})
            </button>
          )}
          <button
            className="secondary"
            disabled={scanning}
            onClick={() => scanGames(true)}
          >
            <RefreshCw className={scanning ? "spin" : ""} />
            {scanning ? "Scanning…" : "Rescan games"}
          </button>
          <button className="primary" onClick={addGame}>
            <Plus />
            Add game
          </button>
        </div>
      </Heading>
      <div className="row between game-tab-row">
        <div
          className="row game-tabs"
          role="group"
          aria-label="Game collections"
        >
          <button
            aria-pressed={tab === "All games"}
            onClick={() => selectTab("All games")}
          >
            <Library />
            All games <span>{games.length}</span>
          </button>
          <button
            aria-pressed={tab === "Focus"}
            onClick={() => selectTab("Focus")}
          >
            <Target />
            Focus <span>{focus.length}</span>
          </button>
          <button
            aria-pressed={tab === "Schedule"}
            onClick={() => selectTab("Schedule")}
          >
            <CalendarDays />
            Schedule
          </button>
          <button
            aria-pressed={tab === "Statistics"}
            onClick={() => selectTab("Statistics")}
          >
            <ChartColumn />
            Statistics
          </button>
        </div>
        {tab === "Focus" && games.length > 0 ? (
          <button
            className="secondary"
            onClick={() => modal({ kind: "focus" })}
          >
            <Target />
            Choose games
          </button>
        ) : (
          <ScanStatus />
        )}
      </div>
      {tab === "Statistics" ? (
        <section className="card inset-panel">
          <Stats />
        </section>
      ) : tab === "Schedule" ? (
        <Schedule games={games} />
      ) : tab === "Focus" && !focus.length && games.length ? (
        <Empty icon={Target} title="What are you playing next?">
          <p>Choose games to keep here, or use the target icon on any game.</p>
          <button className="primary" onClick={() => modal({ kind: "focus" })}>
            Choose focus games
          </button>
        </Empty>
      ) : (
        <>
          <div className="row collection-bar">
            <select
              aria-label="Collection"
              value={collection}
              onChange={(e) => setCollection(e.target.value)}
            >
              <option value="">All collections</option>
              {collections.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              aria-label="Backlog"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All stages</option>
              {backlog.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <button
              className="secondary"
              disabled={!filtered.length}
              onClick={() =>
                setPick(filtered[Math.floor(Math.random() * filtered.length)])
              }
            >
              <Shuffle />
              Pick for me
            </button>
            {pick && filtered.includes(pick) && (
              <button
                className="selection-link truncate"
                onClick={() => modal({ kind: "game", item: pick })}
              >
                {pick.name}
              </button>
            )}
          </div>
          {pick && filtered.includes(pick) && (
            <div className="random-card">
              <GameCard game={pick} list />
            </div>
          )}
          <div className="row toolbar">
            <SearchBox value={query} set={search} placeholder="Search games" />
            <select
              aria-label="Platform"
              value={platform}
              onChange={(e) => filter(e.target.value)}
            >
              {["All platforms", ...platforms].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
            <select
              aria-label="Sort"
              value={sort}
              onChange={(e) => order(e.target.value)}
            >
              {["Recently played", "Most played", "Name"].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
            <Icon
              label="Favorites"
              icon={Star}
              className={fav ? "on filled secondary" : "secondary"}
              onClick={() => only(!fav)}
            />
            <div className="segmented">
              <Icon
                icon={LayoutGrid}
                label="Grid"
                className={!listView ? "selected" : ""}
                onClick={() => prefs({ listView: false })}
              />
              <Icon
                label="List"
                icon={List}
                className={listView ? "selected" : ""}
                onClick={() => prefs({ listView: true })}
              />
            </div>
          </div>
          {scanning && !games.length ? (
            <div
              className="game-grid scanning-load"
              aria-label="Scanning your games"
            >
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} />
              ))}
            </div>
          ) : filtered.length ? (
            <div className={listView ? "stack" : "game-grid"}>
              {filtered.map((g) => (
                <GameCard
                  key={g.id + g.cover.slice(-15)}
                  game={g}
                  list={listView}
                />
              ))}
            </div>
          ) : (
            <Empty
              icon={Gamepad2}
              title={
                games.length
                  ? "No matching games"
                  : scanning
                    ? "Looking for installed games…"
                    : "No games detected"
              }
            >
              {!games.length && !scanning && (
                <>
                  <p>Import a Windows app, shortcut, or launcher.</p>
                  <button className="primary" onClick={addGame}>
                    <Plus />
                    Add game
                  </button>
                </>
              )}
            </Empty>
          )}
        </>
      )}
    </>
  );
}
