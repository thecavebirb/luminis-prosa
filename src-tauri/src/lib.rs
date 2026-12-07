mod commands;
mod sidecar;
mod snapshots;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            commands::open_file,
            commands::save_file,
            commands::export_document,
            commands::compute_screenplay_reports,
            commands::compute_novel_reports,
            commands::list_snapshots,
            commands::create_snapshot,
            commands::restore_snapshot,
            commands::compare_snapshot,
            commands::load_sidecar,
            commands::save_sidecar,
            commands::open_project_folder,
            commands::save_binder_files,
            commands::get_recent_files,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Luminis Prosa");
}
