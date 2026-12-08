use luminis_board_core::project::BoardProject;
use luminis_board_core::script_import::new_default_project;

#[tauri::command]
pub fn board_create_default_project(title: String) -> BoardProject {
    new_default_project(title)
}
