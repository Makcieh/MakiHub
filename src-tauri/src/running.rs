//! A game can outlive its launcher. Only consider a unique, visible game window.
//! Only registered targets and freshly matched sessions can be closed.
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, sync::Mutex};
mod windows;
use windows::{playing, request_close, rule, windows, Identity};
type Games = HashMap<String, Identity>;
#[derive(Default)]
pub struct Library {
    detected: Mutex<Games>,
    manual: Mutex<Games>,
}

impl Library {
    pub fn scanned(&self, items: &[crate::launcher::DetectedGame]) {
        let games = items
            .iter()
            .filter_map(|g| {
                Some((
                    g.target.clone(),
                    rule(&g.kind, &g.target, &g.install, &g.executable)?,
                ))
            })
            .collect();
        *self.detected.lock().unwrap() = games;
    }
    pub fn saved(&self, json: &str) {
        #[derive(Deserialize)]
        struct Entry {
            kind: String,
            target: String,
            source: Option<String>,
        }
        #[derive(Deserialize)]
        struct Saved {
            games: Vec<Entry>,
        }
        let Ok(data) = serde_json::from_str::<Saved>(json) else {
            return;
        };
        let games = data
            .games
            .into_iter()
            .filter(|g| g.source.is_none())
            .filter_map(|g| {
                let identity = rule(&g.kind, &g.target, "", "")?;
                Some((g.target, identity))
            })
            .collect();
        *self.manual.lock().unwrap() = games;
    }
    fn games(&self) -> Games {
        let mut games = self.detected.lock().unwrap().clone();
        games.extend(self.manual.lock().unwrap().clone());
        games
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Running {
    target: String,
    session: String,
    exe: String,
    started_at: u64,
    multiple: bool,
}
#[tauri::command]
pub async fn running_games(library: tauri::State<'_, Library>) -> Result<Vec<Running>, String> {
    let games = library.games();
    if games.is_empty() {
        return Ok(vec![]);
    }
    let windows = windows()?;
    Ok(games
        .into_iter()
        .filter_map(|(target, identity)| {
            let (w, multiple) = playing(&windows, &identity)?;
            Some(Running {
                target,
                session: w.session(),
                started_at: w.started_at(),
                multiple,
                exe: w.path.file_name()?.to_string_lossy().into_owned(),
            })
        })
        .collect())
}
#[tauri::command]
pub async fn stop_game(
    library: tauri::State<'_, Library>,
    target: String,
    session: String,
) -> Result<(), String> {
    let games = library.games();
    let identity = games
        .get(&target)
        .ok_or("Game is no longer in the library.")?;
    request_close(identity, &session)
}
