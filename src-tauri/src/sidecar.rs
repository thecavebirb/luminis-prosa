use std::fs;
use std::path::{Path, PathBuf};

use luminis_core::sidecar::LuminisSidecar;

/// Option A: `<stem>.luminis.json` in the same directory as the manuscript file.
/// Example: `D:\Writing\glass-harbor.md` -> `D:\Writing\glass-harbor.luminis.json`
pub fn sidecar_path_for(doc_path: &str) -> PathBuf {
    let p = Path::new(doc_path);
    let stem = p
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("project");
    let filename = format!("{stem}.luminis.json");
    match p.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.join(filename),
        _ => PathBuf::from(filename),
    }
}

pub fn load_sidecar(doc_path: &str) -> Result<Option<LuminisSidecar>, String> {
    let sp = sidecar_path_for(doc_path);
    if !sp.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&sp)
        .map_err(|e| format!("Failed to read sidecar {}: {e}", sp.display()))?;
    let parsed: LuminisSidecar = serde_json::from_str(&raw)
        .map_err(|e| format!("Failed to parse sidecar {}: {e}", sp.display()))?;
    Ok(Some(parsed))
}

/// Lazy write: only writes `<stem>.luminis.json` if it already exists or has meaningful data.
pub fn save_sidecar(doc_path: &str, sidecar: &LuminisSidecar) -> Result<Option<String>, String> {
    let sp = sidecar_path_for(doc_path);
    if !sp.exists() && !sidecar.has_meaningful_data() {
        return Ok(None);
    }
    if let Some(parent) = sp.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create sidecar directory: {e}"))?;
        }
    }
    let serialized = serde_json::to_string_pretty(sidecar)
        .map_err(|e| format!("Failed to serialize sidecar: {e}"))?;
    let tmp = sp.with_extension("luminis.json.tmp");
    fs::write(&tmp, serialized.as_bytes())
        .map_err(|e| format!("Failed to write temp sidecar: {e}"))?;
    if let Err(rename_err) = fs::rename(&tmp, &sp) {
        fs::write(&sp, serialized.as_bytes())
            .map_err(|e| format!("Failed to write sidecar ({rename_err}): {e}"))?;
        let _ = fs::remove_file(&tmp);
    }
    Ok(Some(sp.to_string_lossy().to_string()))
}
