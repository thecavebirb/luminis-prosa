//! Importers that convert Luminis Prosa scripts (`.fountain` / `.md`) via `luminis-core`
//! into Luminis Board scenes and panels.

use crate::project::BoardProject;

/// Placeholder entry point for future `.fountain` -> `BoardProject` conversion.
pub fn new_default_project(title: impl Into<String>) -> BoardProject {
    let mut project = BoardProject::default();
    project.title = title.into();
    project
}
