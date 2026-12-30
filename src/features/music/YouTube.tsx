import { Pages } from "./Pages";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Disc3,
  FileKey2,
  LogOut,
  Play,
  RefreshCw,
  Youtube,
} from "lucide-react";
import { Dialog, Icon, SearchBox } from "../../components/ui";
import { desktop, native } from "../../lib/desktop";
import { modal, notify, visit } from "../../stores/hub";
import { play } from "../../stores/player";
import type { Track } from "../../lib/model";

type Status = "new" | "ready" | "connected";
type Row = {
  id: string;
  name: string;
  count: number | null;
  privacy: string | null;
  image: string;
  titleMatch: boolean;
};
type Catalog = {
  channel: string;
  playlists: Row[];
  checked: number;
  skipped: number;
};

const cloud = "https://console.cloud.google.com/";
function Setup() {
  const [guide, showGuide] = useState(false);
  return (
    <div className="yt-setup">
      <div className="row">
        <Youtube size={25} />
        <h3>Connect your YouTube library</h3>
      </div>
      <p>
        See playlists you own with “music” in the title or at least one video in
        YouTube’s Music category. Private playlists are included.
      </p>
      <button
        className="secondary self-start"
        onClick={() => modal({ kind: "song" })}
      >
        Add a YouTube link without signing in
      </button>
      <button
        className="selection-link self-start"
        onClick={() => showGuide(true)}
      >
        How to get a Google client file
      </button>
      {guide && (
        <Dialog
          title="Set up YouTube access"
          onDismiss={() => showGuide(false)}
        >
          <div className="yt-setup">
            <ol>
              <li>
                <button onClick={() => visit(cloud + "projectcreate")}>
                  Create a Google Cloud project <ArrowUpRight />
                </button>{" "}
                named MakiHub. Keep it selected for the next steps.
              </li>
              <li>
                <button
                  onClick={() =>
                    visit(cloud + "apis/library/youtube.googleapis.com")
                  }
                >
                  Enable YouTube Data API v3 <ArrowUpRight />
                </button>{" "}
                for that project.
              </li>
              <li>
                In{" "}
                <button onClick={() => visit(cloud + "auth/branding")}>
                  Google Auth Platform <ArrowUpRight />
                </button>
                , enter MakiHub and your email, choose External, then add your
                Google email under{" "}
                <button onClick={() => visit(cloud + "auth/audience")}>
                  Audience → Test users <ArrowUpRight />
                </button>
                . In{" "}
                <button onClick={() => visit(cloud + "auth/scopes")}>
                  Data Access <ArrowUpRight />
                </button>
                , add the YouTube read-only scope (youtube.readonly).
              </li>
              <li>
                Go to{" "}
                <button onClick={() => visit(cloud + "auth/clients")}>
                  Clients <ArrowUpRight />
                </button>
                , create a Desktop app client and download its JSON file.
              </li>
            </ol>
          </div>
        </Dialog>
      )}
      <p>
        Choose your Desktop client JSON to sign in. Access is read-only. Windows
        encrypts sign-in details on this PC.
      </p>
    </div>
  );
}
function Cover({ image }: { image: string }) {
  const [failed, fail] = useState("");
  return (
    <span className="yt-cover">
      {image && failed !== image ? (
        <img
          loading="lazy"
          referrerPolicy="no-referrer"
          src={image}
          alt=""
          onError={() => fail(image)}
        />
      ) : (
        <Disc3 size={21} />
      )}
      <Play size={16} fill="currentColor" />
    </span>
  );
}
export function YouTubeLibrary({ active }: { active: boolean }) {
  const [status, setStatus] = useState<Status>("new");
  const [busy, setBusy] = useState("");
  const [error, fail] = useState("");
  const [catalog, setCatalog] = useState<Catalog>();
  const [q, search] = useState("");
  const [setup, showSetup] = useState(false);
  const initialized = useRef(false);
  const inProgress = useRef(false);
  async function run(message: string, action: () => Promise<void>) {
    if (inProgress.current) return;
    inProgress.current = true;
    setBusy(message);
    fail("");
    try {
      await action();
    } catch (e) {
      if (String(e) !== "Canceled.") fail(String(e));
    } finally {
      setBusy("");
      inProgress.current = false;
    }
  }
  async function sync() {
    setBusy("Checking playlists and video categories…");
    setCatalog(await native<Catalog>("youtube_playlists"));
  }
  useEffect(() => {
    if (!active || !desktop || initialized.current) return;
    initialized.current = true;
    void run("Checking connection…", async () => {
      const saved = await native<Status>("youtube_status");
      setStatus(saved);
      if (saved === "connected") await sync();
    });
  }, [active]);
  function connect(replace: boolean) {
    void run(
      "Choose your file if prompted, then sign in with Google in your browser.",
      async () => {
        try {
          await native("youtube_connect", { replace });
        } finally {
          setStatus(
            await native<Status>("youtube_status").catch(() => "new" as const),
          );
        }
        setCatalog(undefined);
        search("");
        showSetup(false);
        await sync();
      },
    );
  }
  function disconnect() {
    modal({
      kind: "confirm",
      title: "Disconnect YouTube?",
      text: "Remove the Google client and sign-in details from this PC and revoke this project’s access. Your YouTube playlists, local playlists and current queue will stay intact.",
      label: "Disconnect",
      action: () =>
        void run("Disconnecting…", async () => {
          const revoked = await native<boolean>("youtube_disconnect");
          setStatus("new");
          setCatalog(undefined);
          search("");
          showSetup(false);
          if (revoked) notify("YouTube disconnected");
          else
            fail(
              "Disconnected on this PC. Check your Google account to remove any remaining access.",
            );
        }),
    });
  }
  function playRemote(row: Row) {
    void run("Loading playlist…", async () => {
      const tracks = await native<Track[]>("youtube_tracks", { list: row.id });
      if (!tracks.length)
        throw "No playable videos were found. Open this playlist in YouTube Music.";
      play(tracks);
    });
  }
  if (!desktop) return <p>Open MakiHub for Windows to connect YouTube.</p>;
  const connected = status === "connected";
  const results = catalog?.playlists.filter((p) =>
    p.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <div className="yt-library">
      {connected && !setup && (
        <div className="row between">
          <div className="min-w-0">
            <h3 className="truncate">{catalog?.channel || "YouTube"}</h3>
            <small>
              {catalog
                ? catalog.playlists.length +
                  " music playlists · " +
                  catalog.checked +
                  " checked"
                : "Connected"}
            </small>
          </div>
          <div className="row">
            <Icon
              disabled={!!busy}
              icon={RefreshCw}
              label="Sync YouTube playlists"
              onClick={() => void run("Syncing…", sync)}
            />
            <Icon
              disabled={!!busy}
              icon={LogOut}
              label="Disconnect YouTube"
              onClick={disconnect}
            />
          </div>
        </div>
      )}
      {!connected && status === "ready" && !setup && (
        <div>
          <h3>Sign in with Google</h3>
          <p>
            Your desktop client is ready. Allow read-only YouTube access to see
            your music playlists.
          </p>
        </div>
      )}
      {!busy && !error && (status === "new" || setup) && <Setup />}
      {error && (
        <div className="yt-error">
          <p role="alert" className="error">
            {error}
          </p>
          {error.includes("remaining access") && (
            <button
              onClick={() => visit("https://myaccount.google.com/connections")}
            >
              Manage Google access
            </button>
          )}
        </div>
      )}
      {busy ? (
        <div role="status" className="row between">
          <small>{busy}</small>
          {busy !== "Disconnecting…" && (
            <button
              className="secondary"
              onClick={() => void native("youtube_cancel").catch(notify)}
            >
              Cancel
            </button>
          )}
        </div>
      ) : (
        <>
          {(!connected || error || setup) && (
            <div className="row yt-actions">
              {status !== "new" && (
                <button className="primary" onClick={() => connect(false)}>
                  {connected ? "Sign in again" : "Sign in with Google"}
                </button>
              )}
              <button
                className={status === "new" ? "primary" : "secondary"}
                onClick={() => connect(true)}
              >
                <FileKey2 />
                {status === "new"
                  ? "Choose client JSON & sign in"
                  : "Change client file"}
              </button>
            </div>
          )}
          {status !== "new" && (
            <div className="row between yt-links">
              <button onClick={() => showSetup(!setup)}>
                {setup ? "Hide setup" : "Connection setup"}
              </button>
              {status === "ready" && (
                <button onClick={disconnect}>Remove client</button>
              )}
              {connected && !setup && !error && (
                <button onClick={() => connect(false)}>Switch account</button>
              )}
            </div>
          )}
        </>
      )}
      {catalog && !setup && !error && !busy && (
        <>
          {catalog.skipped > 0 && (
            <p>{catalog.skipped} unavailable playlists could not be checked.</p>
          )}
          {catalog.playlists.length > 0 && (
            <SearchBox
              value={q}
              set={search}
              placeholder="Search YouTube playlists"
            />
          )}
          <div className="yt-choices">
            <Pages key={q} items={results ?? []}>
              {(row) => (
                <div className="row track yt-list" key={row.id}>
                  <button
                    title={"Play the full playlist · " + row.name}
                    className="row min-w-0 flex-1 text-left"
                    disabled={!!busy || row.count === 0}
                    onClick={() => playRemote(row)}
                  >
                    <Cover image={row.image} />
                    <div className="min-w-0">
                      <b className="block truncate">{row.name}</b>
                      <small className="block truncate">
                        {[
                          row.count === null
                            ? ""
                            : row.count +
                              " " +
                              (row.count === 1 ? "video" : "videos"),
                          row.privacy,
                          row.titleMatch ? "Music in title" : "Music video",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </div>
                  </button>
                  <Icon
                    label={"Open " + row.name + " in YouTube Music"}
                    icon={ArrowUpRight}
                    onClick={() =>
                      visit(
                        "https://music.youtube.com/playlist?list=" +
                          encodeURIComponent(row.id),
                      )
                    }
                  />
                </div>
              )}
            </Pages>
            {!results?.length && (
              <p>
                {q
                  ? "No matching playlists."
                  : "No playlists matched. Only playlists you own with “music” in the title or a video in the Music category appear here."}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
