use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DocumentKind {
    Screenplay,
    Novel,
    Panel,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PaperSize {
    UsLetter,
    A4,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NovelLayout {
    Book,
    Shunn,
    Flow,
    ShortStory,
    WebNovel,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum InlineRun {
    Text {
        text: String,
        #[serde(default)]
        bold: bool,
        #[serde(default)]
        italic: bool,
        #[serde(default)]
        underline: bool,
        #[serde(default)]
        strike: bool,
    },
    Note {
        text: String,
    },
}

impl InlineRun {
    pub fn plain(text: impl Into<String>) -> Self {
        Self::Text {
            text: text.into(),
            bold: false,
            italic: false,
            underline: false,
            strike: false,
        }
    }

    pub fn is_empty(&self) -> bool {
        match self {
            InlineRun::Text { text, .. } => text.is_empty(),
            InlineRun::Note { text } => text.is_empty(),
        }
    }
}

pub fn runs_plain_text(runs: &[InlineRun]) -> String {
    let mut out = String::new();
    for r in runs {
        if let InlineRun::Text { text, .. } = r {
            out.push_str(text);
        }
    }
    out
}

pub fn count_words_in_runs(runs: &[InlineRun]) -> usize {
    let mut total = 0;
    for r in runs {
        if let InlineRun::Text { text, .. } = r {
            total += text.split_whitespace().count();
        }
    }
    total
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TitlePageEntry {
    pub key: String,
    pub values: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum DualColumnBlock {
    Character {
        id: String,
        name: String,
        #[serde(default)]
        extension: Option<String>,
        #[serde(default)]
        forced: bool,
    },
    Parenthetical {
        id: String,
        runs: Vec<InlineRun>,
    },
    Dialogue {
        id: String,
        runs: Vec<InlineRun>,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ScreenplayBlock {
    SceneHeading {
        id: String,
        runs: Vec<InlineRun>,
        #[serde(default)]
        scene_number: Option<String>,
        #[serde(default)]
        forced: bool,
    },
    Action {
        id: String,
        runs: Vec<InlineRun>,
        #[serde(default)]
        forced: bool,
    },
    Character {
        id: String,
        name: String,
        #[serde(default)]
        extension: Option<String>,
        #[serde(default)]
        forced: bool,
        #[serde(default)]
        dual: bool,
    },
    Parenthetical {
        id: String,
        runs: Vec<InlineRun>,
    },
    Dialogue {
        id: String,
        runs: Vec<InlineRun>,
    },
    DualDialogue {
        id: String,
        left: Vec<DualColumnBlock>,
        right: Vec<DualColumnBlock>,
    },
    Transition {
        id: String,
        runs: Vec<InlineRun>,
        #[serde(default)]
        forced: bool,
    },
    Centered {
        id: String,
        runs: Vec<InlineRun>,
    },
    Lyric {
        id: String,
        runs: Vec<InlineRun>,
    },
    Section {
        id: String,
        depth: u8,
        text: String,
    },
    Synopsis {
        id: String,
        text: String,
    },
    PageBreak {
        id: String,
    },
    Boneyard {
        id: String,
        text: String,
    },
}

impl ScreenplayBlock {
    pub fn id(&self) -> &str {
        match self {
            ScreenplayBlock::SceneHeading { id, .. }
            | ScreenplayBlock::Action { id, .. }
            | ScreenplayBlock::Character { id, .. }
            | ScreenplayBlock::Parenthetical { id, .. }
            | ScreenplayBlock::Dialogue { id, .. }
            | ScreenplayBlock::DualDialogue { id, .. }
            | ScreenplayBlock::Transition { id, .. }
            | ScreenplayBlock::Centered { id, .. }
            | ScreenplayBlock::Lyric { id, .. }
            | ScreenplayBlock::Section { id, .. }
            | ScreenplayBlock::Synopsis { id, .. }
            | ScreenplayBlock::PageBreak { id }
            | ScreenplayBlock::Boneyard { id, .. } => id,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct ScreenplayDoc {
    #[serde(default)]
    pub title_page: Vec<TitlePageEntry>,
    #[serde(default)]
    pub blocks: Vec<ScreenplayBlock>,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct NovelMetadata {
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub subtitle: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub surname: String,
    #[serde(default)]
    pub draft_date: String,
    #[serde(default)]
    pub target_words: Option<u32>,
    #[serde(default)]
    pub cover_style: String,
    #[serde(default)]
    pub cover_bg: String,
    #[serde(default)]
    pub cover_text: String,
    #[serde(default)]
    pub cover_accent: String,
    #[serde(default)]
    pub cover_image: String,
    #[serde(default)]
    pub extra: Vec<(String, String)>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum NovelBlock {
    ChapterHeading {
        id: String,
        text: String,
        #[serde(default)]
        synopsis: Option<String>,
    },
    SceneHeading {
        id: String,
        text: String,
        #[serde(default)]
        synopsis: Option<String>,
    },
    SceneBreak {
        id: String,
    },
    Paragraph {
        id: String,
        runs: Vec<InlineRun>,
    },
    BlockQuote {
        id: String,
        runs: Vec<InlineRun>,
    },
    Boneyard {
        id: String,
        text: String,
    },
}

impl NovelBlock {
    pub fn id(&self) -> &str {
        match self {
            NovelBlock::ChapterHeading { id, .. }
            | NovelBlock::SceneHeading { id, .. }
            | NovelBlock::SceneBreak { id }
            | NovelBlock::Paragraph { id, .. }
            | NovelBlock::BlockQuote { id, .. }
            | NovelBlock::Boneyard { id, .. } => id,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct NovelDoc {
    #[serde(default)]
    pub metadata: NovelMetadata,
    #[serde(default)]
    pub blocks: Vec<NovelBlock>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PanelFormat {
    #[default]
    Comic,
    Webtoon,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PanelHeight {
    Tight,
    #[default]
    Standard,
    Tall,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PanelLineKind {
    Dialogue,
    Caption,
    Sfx,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PanelLine {
    #[serde(default)]
    pub id: String,
    pub kind: PanelLineKind,
    #[serde(default)]
    pub character: Option<String>,
    #[serde(default)]
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PanelItem {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub shot: String,
    #[serde(default)]
    pub height: PanelHeight,
    #[serde(default)]
    pub visual: String,
    #[serde(default)]
    pub lines: Vec<PanelLine>,
    #[serde(rename = "scrollGapAfter", alias = "scroll_gap_after", default)]
    pub scroll_gap_after: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct PanelContainer {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub hook: Option<String>,
    #[serde(default)]
    pub panels: Vec<PanelItem>,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct PanelScriptDoc {
    #[serde(default)]
    pub format: PanelFormat,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub issue_or_episode: String,
    #[serde(default)]
    pub containers: Vec<PanelContainer>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", content = "doc", rename_all = "snake_case")]
pub enum DocumentPayload {
    Screenplay(ScreenplayDoc),
    Novel(NovelDoc),
    Panel(PanelScriptDoc),
}
