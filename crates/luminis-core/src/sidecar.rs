use std::collections::HashMap;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CodexCategory {
    Character,
    Location,
    Object,
    Lore,
    Subplot,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CodexEntry {
    pub id: String,
    pub category: CodexCategory,
    pub name: String,
    #[serde(default)]
    pub aliases: Vec<String>,
    #[serde(default)]
    pub summary: String,
    #[serde(default)]
    pub notes: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlotLane {
    pub id: String,
    pub name: String,
    pub color: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CompilePreset {
    pub id: String,
    pub name: String,
    pub format: String,
    #[serde(default = "default_true")]
    pub include_title_page: bool,
    #[serde(default)]
    pub include_notes: bool,
    #[serde(default)]
    pub include_synopses: bool,
    #[serde(default)]
    pub watermark: String,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RevisionSet {
    pub id: String,
    pub name: String,
    pub color: String,
    pub date: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct RevisionState {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub active_set_id: String,
    #[serde(default)]
    pub sets: Vec<RevisionSet>,
    /// block_id -> revision_set_id
    #[serde(default)]
    pub revised_blocks: HashMap<String, String>,
    #[serde(default)]
    pub pages_locked: bool,
    /// block_id -> locked page number at time of lock
    #[serde(default)]
    pub locked_page_map: HashMap<String, usize>,
    #[serde(default)]
    pub omitted_scene_ids: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LuminisSidecar {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default)]
    pub doc_id: String,
    #[serde(default)]
    pub codex: Vec<CodexEntry>,
    #[serde(default)]
    pub plot_lanes: Vec<PlotLane>,
    /// scene/chapter block_id -> list of lane IDs
    #[serde(default)]
    pub card_lanes: HashMap<String, Vec<String>>,
    /// scene/chapter block_id -> hex color
    #[serde(default)]
    pub card_colors: HashMap<String, String>,
    #[serde(default)]
    pub excluded_scene_ids: Vec<String>,
    #[serde(default)]
    pub compile_presets: Vec<CompilePreset>,
    #[serde(default)]
    pub revision: RevisionState,
    #[serde(default)]
    pub session_target_words: Option<u32>,
    #[serde(default)]
    pub custom_dictionary: Vec<String>,
}

fn default_version() -> u32 {
    1
}

impl Default for LuminisSidecar {
    fn default() -> Self {
        Self {
            version: 1,
            doc_id: String::new(),
            codex: Vec::new(),
            plot_lanes: Vec::new(),
            card_lanes: HashMap::new(),
            card_colors: HashMap::new(),
            excluded_scene_ids: Vec::new(),
            compile_presets: Vec::new(),
            revision: RevisionState::default(),
            session_target_words: None,
            custom_dictionary: Vec::new(),
        }
    }
}

impl LuminisSidecar {
    /// Returns true if the writer has added any meaningful project metadata
    /// that warrants writing a `.luminis.json` sidecar file beside the manuscript.
    pub fn has_meaningful_data(&self) -> bool {
        !self.codex.is_empty()
            || !self.plot_lanes.is_empty()
            || !self.card_lanes.is_empty()
            || !self.card_colors.is_empty()
            || !self.excluded_scene_ids.is_empty()
            || !self.compile_presets.is_empty()
            || self.revision.enabled
            || !self.revision.revised_blocks.is_empty()
            || self.revision.pages_locked
            || !self.revision.omitted_scene_ids.is_empty()
            || self.session_target_words.is_some()
            || !self.custom_dictionary.is_empty()
    }
}
