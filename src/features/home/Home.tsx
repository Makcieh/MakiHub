import { Week } from "./Week";
import { Dashboard, DashboardTools, ModeContext } from "./Dashboard";
import { useContext, useEffect, useState } from "react";
import {
  Gamepad2,
  Plus,
  ArrowRight,
  Search,
  Music2,
  Cloud,
  Sun,
  Sunset,
  Moon,
  Layers,
  AudioLines,
  Play,
} from "lucide-react";
import { useGames, useHub, modal, go, useSessions } from "../../stores/hub";
import { TodayGames } from "../games/Planner";
import { TodayTasks } from "../tasks/Tasks";
import { GameCard, addGame } from "../games/GameCard";
const addProject = () => modal({ kind: "project" });
import { ProjectShortcuts } from "../projects/ProjectLogo";
import { addSong } from "../music/Music";
import { Brief } from "./Brief";
import { HomePlayer } from "./HomePlayer";
import { play } from "../../stores/player";
import { Landscape } from "./Landscape";
import { PinnedApps } from "./PinnedApps";
import { PinnedGames } from "./PinnedGames";
export function Home() {
  const games = useGames();
  const mode = useContext(ModeContext);
  const { projects, prefs, queue, index, liked } = useHub((s) => s.data);
  const [date, setDate] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setDate(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  const h = date.getHours();
  const greeting = h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
  const Weather = h < 6 || h >= 18 ? Moon : h >= 16 ? Sunset : Sun;
  const session = useSessions();
  const gamePins = games.filter((g) => g.pinned);
  // Pins have their own shortcuts in every layout. Save the cards for other games.
  const unpinned = games.filter((g) => !g.pinned);
  const played = unpinned
    .filter((g) => session(g) || g.lastPlayed)
    .sort(
      (a, b) =>
        Number(!!session(b)) - Number(!!session(a)) ||
        b.lastPlayed - a.lastPlayed,
    )
    .slice(0, 3);
  const installed = useHub((s) => s.installed);
  const favorites = unpinned.filter((g) => g.favorite).slice(0, 3);
  const recent =
    mode === "Gaming" && favorites.length
      ? favorites
      : played.length
        ? played
        : unpinned
            .filter((g) => g.source)
            .sort(
              (a, b) =>
                Number(!!installed?.get(b.source!)) -
                Number(!!installed?.get(a.source!)),
            )
            .slice(0, 3);
  const pinned = projects.filter((p) => p.pinned);
  const track = queue[index];
  return (
    <>
      <div className="row between welcome">
        <div className="row min-w-0 flex-1">
          {prefs.avatar && <img src={prefs.avatar} alt="" className="avatar" />}
          <div className="min-w-0 flex-1">
            <div className="row date">
              <Weather size={17} />
              {date.toLocaleDateString("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
              <TodayTasks date={date} />
            </div>
            <h1 className="truncate">
              {prefs.greeting?.trim() || "Good " + greeting}
              {prefs.name.trim() && ", " + prefs.name.trim()}
            </h1>
          </div>
        </div>
        <div className="home-actions">
          <div className="row">
            <DashboardTools />
            <button
              className="search-box row quick"
              aria-label="Search anything"
              onClick={() => modal({ kind: "palette" })}
            >
              <Search size={17} />
              <span className="flex-1 text-left">Search anything</span>
              <kbd>Ctrl {(prefs.keys?.search ?? "k").toUpperCase()}</kbd>
            </button>
          </div>
          {!gamePins.length && <PinnedApps />}
        </div>
        {gamePins.length > 0 && (
          <div className="home-shortcuts">
            <PinnedGames games={gamePins} />
            <PinnedApps />
          </div>
        )}
      </div>
      <Brief date={date} />
      {!prefs.hideBrief && mode !== "Focus" && <Week date={date} />}
      {mode !== "Focus" && mode !== "Chill" && (
        <TodayGames games={games} date={date} />
      )}
      <Dashboard
        games={
          gamePins.length && !recent.length ? null : (
            <section className="min-w-0">
              <div className="section-heading">
                <h2>
                  <Gamepad2 />
                  {mode === "Gaming" && favorites.length
                    ? "Favorites"
                    : !played.length && recent.length
                      ? "Installed games"
                      : "Continue playing"}
                </h2>
                <button onClick={() => go("Games")}>
                  Library <ArrowRight />
                </button>
              </div>
              {recent.length ? (
                <div className="recent">
                  {recent.map((g) => (
                    <GameCard key={g.id} game={g} home />
                  ))}
                  {recent.length < 3 && (
                    <button className="add-tile" onClick={addGame}>
                      <Plus />
                      Add game
                    </button>
                  )}
                </div>
              ) : (
                <div className="hero">
                  <Landscape />
                  <div className="relative">
                    <h2>
                      {games.length ? "Pick up a game" : "Add your first game"}
                    </h2>
                    <p>
                      {games.length
                        ? "Play or pin a game to see it here."
                        : "Bring your favorite games together."}
                    </p>
                    <button
                      className="primary"
                      onClick={games.length ? () => go("Games") : addGame}
                    >
                      {games.length ? (
                        <>
                          <Play />
                          Open library
                        </>
                      ) : (
                        <>
                          <Plus />
                          Add game
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )
        }
        music={
          <section className="min-w-0">
            <div className="section-heading">
              <h2>
                <Music2 />
                Now playing
              </h2>
              <button onClick={() => go("Music")}>
                Music <ArrowRight />
              </button>
            </div>
            {track ? (
              <HomePlayer track={track} />
            ) : (
              <div className="card mix">
                <div className="album">
                  <div className="record">
                    <div />
                  </div>
                  <div className="sleeve">
                    <AudioLines />
                  </div>
                </div>
                <div className="text-center">
                  <h3>{liked.length ? "Quick mix" : "No track playing"}</h3>
                  <p>
                    {liked.length
                      ? "Play your liked tracks"
                      : "Play a track or playlist from YouTube."}
                  </p>
                </div>
                <button
                  className="secondary"
                  onClick={
                    liked.length
                      ? () =>
                          play(liked, Math.floor(Math.random() * liked.length))
                      : addSong
                  }
                >
                  {liked.length ? (
                    <>
                      <Play />
                      Play mix
                    </>
                  ) : (
                    <>
                      <Plus />
                      Add music
                    </>
                  )}
                </button>
              </div>
            )}
          </section>
        }
        projects={
          <>
            <div className="section-heading project-heading">
              <h2>
                <Cloud />
                Pinned projects
              </h2>
              <button onClick={() => go("Projects")}>
                All projects <ArrowRight />
              </button>
            </div>
            {pinned.length ? (
              <ProjectShortcuts projects={pinned} />
            ) : (
              <div className="card row new-project">
                <div className="layers">
                  <Layers />
                </div>
                <div className="flex-1">
                  <h3>No pinned projects</h3>
                  <p>Pin your Cloudflare Pages and Workers for quick access.</p>
                </div>
                <button
                  className="secondary"
                  onClick={projects.length ? () => go("Projects") : addProject}
                >
                  {projects.length ? (
                    "Browse projects"
                  ) : (
                    <>
                      <Plus />
                      Add project
                    </>
                  )}
                </button>
              </div>
            )}
          </>
        }
      />
    </>
  );
}
