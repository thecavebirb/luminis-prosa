use std::fs;
use std::io;
use std::path::{Component, Path, PathBuf};

use luminis_board_core::project::BoardProject;
use luminis_board_core::script_import::new_default_project;

#[tauri::command]
pub fn board_create_default_project(title: String) -> BoardProject {
    new_default_project(title)
}

fn hex_nibble(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

fn decode_percent_utf8(input: &str) -> Result<String, String> {
    let raw = input.as_bytes();
    let mut out = Vec::with_capacity(raw.len());
    let mut i = 0;
    while i < raw.len() {
        if raw[i] == b'%' {
            if i + 2 >= raw.len() {
                return Err("Invalid percent-encoded path header.".into());
            }
            let hi = hex_nibble(raw[i + 1])
                .ok_or_else(|| "Invalid percent-encoded path header.".to_string())?;
            let lo = hex_nibble(raw[i + 2])
                .ok_or_else(|| "Invalid percent-encoded path header.".to_string())?;
            out.push((hi << 4) | lo);
            i += 3;
        } else {
            out.push(raw[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|_| "Invalid UTF-8 in path header.".into())
}

fn resolve_safe_rel_path(root: &Path, rel: &str) -> Result<PathBuf, String> {
    let mut target = root.to_path_buf();
    let mut pushed = false;
    for segment in rel.split(['/', '\\']) {
        if segment.is_empty() || segment == "." {
            continue;
        }
        let seg_path = Path::new(segment);
        let mut comps = seg_path.components();
        match (comps.next(), comps.next()) {
            (Some(Component::Normal(part)), None) => {
                target.push(part);
                pushed = true;
            }
            _ => {
                return Err(format!("Unsafe relative path segment: {rel}"));
            }
        }
    }
    if !pushed {
        return Err("Relative path must not be empty.".into());
    }
    Ok(target)
}

fn atomic_write_bytes(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create directory {}: {e}", parent.display()))?;
        }
    }
    let mut tmp_os = path.as_os_str().to_os_string();
    tmp_os.push(".luminis.tmp");
    let tmp = PathBuf::from(tmp_os);
    fs::write(&tmp, bytes)
        .map_err(|e| format!("Failed to write temp file {}: {e}", tmp.display()))?;
    if let Err(rename_err) = fs::rename(&tmp, path) {
        // Fallback on Windows when replacing an existing destination file
        fs::write(path, bytes)
            .map_err(|e| format!("Failed to write {} ({rename_err}): {e}", path.display()))?;
        let _ = fs::remove_file(&tmp);
    }
    Ok(())
}

#[tauri::command]
pub fn board_read_file_bytes(
    path: String,
    rel_path: Option<String>,
) -> Result<tauri::ipc::Response, String> {
    let target = match rel_path {
        Some(rel) if !rel.is_empty() => resolve_safe_rel_path(Path::new(&path), &rel)?,
        _ => PathBuf::from(&path),
    };
    match fs::read(&target) {
        Ok(bytes) => Ok(tauri::ipc::Response::new(bytes)),
        Err(err) if err.kind() == io::ErrorKind::NotFound => {
            Err(format!("NOT_FOUND:{}", target.display()))
        }
        Err(err) => Err(format!("Failed to read {}: {err}", target.display())),
    }
}

#[tauri::command]
pub fn board_write_file_bytes(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let encoded_path = request
        .headers()
        .get("x-file-path")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| "Missing x-file-path header.".to_string())?;
    let file_path = decode_percent_utf8(encoded_path)?;

    let rel_path = match request.headers().get("x-rel-path") {
        Some(val) => {
            let encoded = val
                .to_str()
                .map_err(|_| "Invalid x-rel-path header.".to_string())?;
            let decoded = decode_percent_utf8(encoded)?;
            if decoded.is_empty() {
                None
            } else {
                Some(decoded)
            }
        }
        None => None,
    };

    let target = match rel_path {
        Some(rel) => resolve_safe_rel_path(Path::new(&file_path), &rel)?,
        None => PathBuf::from(&file_path),
    };

    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected raw binary payload.".into());
    };

    atomic_write_bytes(&target, bytes)
}

#[tauri::command]
pub fn board_resolve_project_dir(path: String) -> Result<String, String> {
    let root = Path::new(&path);
    if !root.exists() {
        return Err(format!("NOT_FOUND:{path}"));
    }
    if !root.is_dir() {
        return Err(format!("Selected path is not a folder: {path}"));
    }
    if root.join("project.json").is_file() {
        return Ok(path);
    }
    let entries = fs::read_dir(root)
        .map_err(|e| format!("Failed to inspect folder {}: {e}", root.display()))?;
    for entry in entries.flatten() {
        let candidate = entry.path();
        if candidate.is_dir() {
            let ends_lboard = candidate
                .file_name()
                .and_then(|n| n.to_str())
                .map(|n| n.to_ascii_lowercase().ends_with(".lboard"))
                .unwrap_or(false);
            if ends_lboard && candidate.join("project.json").is_file() {
                return Ok(candidate.to_string_lossy().into_owned());
            }
        }
    }
    Err("Selected folder does not contain a Luminis Board project.json file.".into())
}

#[tauri::command]
pub fn board_prepare_save_dir(path: String, folder_name: String) -> Result<String, String> {
    let root = Path::new(&path);
    let ends_lboard = root
        .file_name()
        .and_then(|n| n.to_str())
        .map(|n| n.to_ascii_lowercase().ends_with(".lboard"))
        .unwrap_or(false);
    let target = if ends_lboard || root.join("project.json").is_file() {
        root.to_path_buf()
    } else {
        resolve_safe_rel_path(root, &folder_name)?
    };
    fs::create_dir_all(&target)
        .map_err(|e| format!("Failed to create project folder {}: {e}", target.display()))?;
    Ok(target.to_string_lossy().into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decode_percent_utf8_handles_windows_and_unicode_paths() {
        let encoded = "C%3A%5CUsers%5CTest%20User%5C%E6%97%A5%E6%9C%AC%E8%AA%9E.lboard";
        let decoded = decode_percent_utf8(encoded).expect("valid utf-8 percent encoding");
        assert_eq!(decoded, "C:\\Users\\Test User\\日本語.lboard");
    }

    #[test]
    fn decode_percent_utf8_rejects_malformed_escape() {
        assert!(decode_percent_utf8("bad%2").is_err());
        assert!(decode_percent_utf8("bad%ZZ").is_err());
    }

    #[test]
    fn resolve_safe_rel_path_blocks_traversal() {
        let root = Path::new("/tmp/project");
        assert!(resolve_safe_rel_path(root, "../escape.txt").is_err());
        assert!(resolve_safe_rel_path(root, "panels/../../escape.txt").is_err());
        assert!(resolve_safe_rel_path(root, "").is_err());

        let ok = resolve_safe_rel_path(root, "panels/SC01_P01/panel.svg").unwrap();
        assert_eq!(ok, root.join("panels").join("SC01_P01").join("panel.svg"));
    }

    #[test]
    fn prepare_and_resolve_project_dir_round_trip() {
        let base = std::env::temp_dir().join(format!(
            "luminis_board_test_{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(&base).unwrap();

        let created = board_prepare_save_dir(
            base.to_string_lossy().into_owned(),
            "Demo.lboard".into(),
        )
        .unwrap();
        let proj_json = Path::new(&created).join("project.json");
        atomic_write_bytes(&proj_json, b"{\"id\":\"p1\"}").unwrap();

        // Resolving either parent dir or direct .lboard dir finds Demo.lboard
        let resolved_from_parent =
            board_resolve_project_dir(base.to_string_lossy().into_owned()).unwrap();
        assert_eq!(Path::new(&resolved_from_parent), Path::new(&created));

        let resolved_direct = board_resolve_project_dir(created.clone()).unwrap();
        assert_eq!(Path::new(&resolved_direct), Path::new(&created));

        // Preparing again on an existing project dir reuses it instead of nesting
        let reused =
            board_prepare_save_dir(created.clone(), "Demo.lboard".into()).unwrap();
        assert_eq!(Path::new(&reused), Path::new(&created));

        let _ = fs::remove_dir_all(&base);
    }
}
