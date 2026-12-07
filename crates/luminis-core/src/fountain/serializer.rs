use crate::fountain::parser::{
    is_standard_scene_heading, is_standard_transition,
};
use crate::model::{
    runs_plain_text, DualColumnBlock, InlineRun, ScreenplayBlock, ScreenplayDoc,
};

pub fn serialize_fountain(doc: &ScreenplayDoc) -> String {
    let mut out = String::new();

    if !doc.title_page.is_empty() {
        for entry in &doc.title_page {
            if entry.values.is_empty() {
                out.push_str(&format!("{}:\n", entry.key));
            } else if entry.values.len() == 1 {
                out.push_str(&format!("{}: {}\n", entry.key, entry.values[0]));
            } else {
                out.push_str(&format!("{}:\n", entry.key));
                for val in &entry.values {
                    out.push_str(&format!("    {}\n", val));
                }
            }
        }
        out.push('\n');
    }

    let len = doc.blocks.len();
    for (idx, block) in doc.blocks.iter().enumerate() {
        let prev = if idx > 0 {
            Some(&doc.blocks[idx - 1])
        } else {
            None
        };

        let needs_blank_before = match (prev, block) {
            (None, _) => false,
            (
                Some(ScreenplayBlock::Character { .. })
                | Some(ScreenplayBlock::Parenthetical { .. })
                | Some(ScreenplayBlock::Dialogue { .. }),
                ScreenplayBlock::Parenthetical { .. } | ScreenplayBlock::Dialogue { .. },
            ) => false,
            _ => true,
        };

        if needs_blank_before {
            out.push('\n');
        }

        match block {
            ScreenplayBlock::SceneHeading {
                runs,
                scene_number,
                forced,
                ..
            } => {
                let text = serialize_inline_runs(runs);
                let plain = runs_plain_text(runs);
                if *forced || !is_standard_scene_heading(plain.trim()) {
                    out.push('.');
                }
                out.push_str(text.trim());
                if let Some(num) = scene_number {
                    if !num.trim().is_empty() {
                        out.push_str(&format!(" #{}#", num.trim()));
                    }
                }
                out.push('\n');
            }
            ScreenplayBlock::Action { runs, forced, .. } => {
                let text = serialize_inline_runs(runs);
                if *forced {
                    out.push('!');
                    out.push_str(&text);
                } else {
                    let trimmed = text.trim();
                    if is_standard_scene_heading(trimmed) || is_standard_transition(trimmed) {
                        out.push('!');
                    }
                    out.push_str(&text);
                }
                out.push('\n');
            }
            ScreenplayBlock::Character {
                name,
                extension,
                forced,
                dual,
                ..
            } => {
                let has_lower = name.chars().any(|c| c.is_ascii_lowercase());
                if *forced || has_lower {
                    out.push('@');
                }
                out.push_str(name.trim());
                if let Some(ext) = extension {
                    if !ext.trim().is_empty() {
                        out.push_str(&format!(" ({})", ext.trim()));
                    }
                }
                if *dual {
                    out.push_str(" ^");
                }
                out.push('\n');
            }
            ScreenplayBlock::Parenthetical { runs, .. } => {
                let text = serialize_inline_runs(runs);
                let trimmed = text.trim();
                if trimmed.starts_with('(') && trimmed.ends_with(')') {
                    out.push_str(trimmed);
                } else {
                    out.push_str(&format!("({})", trimmed));
                }
                out.push('\n');
            }
            ScreenplayBlock::Dialogue { runs, .. } => {
                let text = serialize_inline_runs(runs);
                if text.is_empty() {
                    out.push_str("  \n");
                } else {
                    out.push_str(&text);
                    out.push('\n');
                }
            }
            ScreenplayBlock::DualDialogue { left, right, .. } => {
                serialize_dual_column(&mut out, left, false);
                out.push('\n');
                serialize_dual_column(&mut out, right, true);
            }
            ScreenplayBlock::Transition { runs, forced, .. } => {
                let text = serialize_inline_runs(runs);
                let plain = runs_plain_text(runs);
                if *forced || !is_standard_transition(plain.trim()) {
                    out.push_str("> ");
                }
                out.push_str(text.trim());
                out.push('\n');
            }
            ScreenplayBlock::Centered { runs, .. } => {
                let text = serialize_inline_runs(runs);
                out.push_str(&format!("> {} <\n", text.trim()));
            }
            ScreenplayBlock::Lyric { runs, .. } => {
                let text = serialize_inline_runs(runs);
                out.push_str(&format!("~{}\n", text));
            }
            ScreenplayBlock::Section { depth, text, .. } => {
                let hashes = "#".repeat((*depth).clamp(1, 6) as usize);
                out.push_str(&format!("{} {}\n", hashes, text.trim()));
            }
            ScreenplayBlock::Synopsis { text, .. } => {
                out.push_str(&format!("= {}\n", text.trim()));
            }
            ScreenplayBlock::PageBreak { .. } => {
                out.push_str("===\n");
            }
            ScreenplayBlock::Boneyard { text, .. } => {
                out.push_str(&format!("/*\n{}\n*/\n", text.trim()));
            }
        }

        let _ = len;
    }

    out
}

fn serialize_dual_column(out: &mut String, cols: &[DualColumnBlock], is_right: bool) {
    for b in cols {
        match b {
            DualColumnBlock::Character {
                name,
                extension,
                forced,
                ..
            } => {
                let has_lower = name.chars().any(|c| c.is_ascii_lowercase());
                if *forced || has_lower {
                    out.push('@');
                }
                out.push_str(name.trim());
                if let Some(ext) = extension {
                    if !ext.trim().is_empty() {
                        out.push_str(&format!(" ({})", ext.trim()));
                    }
                }
                if is_right {
                    out.push_str(" ^");
                }
                out.push('\n');
            }
            DualColumnBlock::Parenthetical { runs, .. } => {
                let text = serialize_inline_runs(runs);
                let trimmed = text.trim();
                if trimmed.starts_with('(') && trimmed.ends_with(')') {
                    out.push_str(trimmed);
                } else {
                    out.push_str(&format!("({})", trimmed));
                }
                out.push('\n');
            }
            DualColumnBlock::Dialogue { runs, .. } => {
                let text = serialize_inline_runs(runs);
                if text.is_empty() {
                    out.push_str("  \n");
                } else {
                    out.push_str(&text);
                    out.push('\n');
                }
            }
        }
    }
}

pub fn serialize_inline_runs(runs: &[InlineRun]) -> String {
    let mut out = String::new();
    for run in runs {
        match run {
            InlineRun::Note { text } => {
                out.push_str(&format!("[[{}]]", text));
            }
            InlineRun::Text {
                text,
                bold,
                italic,
                underline,
                ..
            } => {
                if text.is_empty() {
                    continue;
                }
                let mut prefix = String::new();
                let mut suffix = String::new();
                if *underline {
                    prefix.push('_');
                    suffix.insert(0, '_');
                }
                if *bold && *italic {
                    prefix.push_str("***");
                    suffix.insert_str(0, "***");
                } else if *bold {
                    prefix.push_str("**");
                    suffix.insert_str(0, "**");
                } else if *italic {
                    prefix.push('*');
                    suffix.insert(0, '*');
                }
                out.push_str(&prefix);
                out.push_str(text);
                out.push_str(&suffix);
            }
        }
    }
    out
}
