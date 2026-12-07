use crate::model::{InlineRun, NovelBlock, NovelDoc, NovelMetadata};

pub fn serialize_novel_markdown(doc: &NovelDoc) -> String {
    let mut out = String::new();

    if has_metadata(&doc.metadata) {
        out.push_str("---\n");
        if !doc.metadata.title.is_empty() {
            out.push_str(&format!("title: {}\n", quote_yaml_if_needed(&doc.metadata.title)));
        }
        if !doc.metadata.subtitle.is_empty() {
            out.push_str(&format!(
                "subtitle: {}\n",
                quote_yaml_if_needed(&doc.metadata.subtitle)
            ));
        }
        if !doc.metadata.author.is_empty() {
            out.push_str(&format!("author: {}\n", quote_yaml_if_needed(&doc.metadata.author)));
        }
        if !doc.metadata.surname.is_empty() {
            out.push_str(&format!(
                "surname: {}\n",
                quote_yaml_if_needed(&doc.metadata.surname)
            ));
        }
        if !doc.metadata.draft_date.is_empty() {
            out.push_str(&format!(
                "draft_date: {}\n",
                quote_yaml_if_needed(&doc.metadata.draft_date)
            ));
        }
        if let Some(target) = doc.metadata.target_words {
            out.push_str(&format!("target_words: {}\n", target));
        }
        if !doc.metadata.cover_style.is_empty() {
            out.push_str(&format!(
                "cover_style: {}\n",
                quote_yaml_if_needed(&doc.metadata.cover_style)
            ));
        }
        if !doc.metadata.cover_bg.is_empty() {
            out.push_str(&format!(
                "cover_bg: {}\n",
                quote_yaml_if_needed(&doc.metadata.cover_bg)
            ));
        }
        if !doc.metadata.cover_text.is_empty() {
            out.push_str(&format!(
                "cover_text: {}\n",
                quote_yaml_if_needed(&doc.metadata.cover_text)
            ));
        }
        if !doc.metadata.cover_accent.is_empty() {
            out.push_str(&format!(
                "cover_accent: {}\n",
                quote_yaml_if_needed(&doc.metadata.cover_accent)
            ));
        }
        if !doc.metadata.cover_image.is_empty() {
            out.push_str(&format!(
                "cover_image: {}\n",
                quote_yaml_if_needed(&doc.metadata.cover_image)
            ));
        }
        for (k, v) in &doc.metadata.extra {
            out.push_str(&format!("{}: {}\n", k, quote_yaml_if_needed(v)));
        }
        out.push_str("---\n\n");
    }

    for (idx, block) in doc.blocks.iter().enumerate() {
        if idx > 0 {
            out.push('\n');
        }
        match block {
            NovelBlock::ChapterHeading { text, synopsis, .. } => {
                out.push_str(&format!("# {}\n", text.trim()));
                if let Some(syn) = synopsis {
                    let s = syn.trim();
                    if !s.is_empty() {
                        out.push_str(&format!("<!-- synopsis: {} -->\n", s));
                    }
                }
            }
            NovelBlock::SceneHeading { text, synopsis, .. } => {
                out.push_str(&format!("## {}\n", text.trim()));
                if let Some(syn) = synopsis {
                    let s = syn.trim();
                    if !s.is_empty() {
                        out.push_str(&format!("<!-- synopsis: {} -->\n", s));
                    }
                }
            }
            NovelBlock::SceneBreak { .. } => {
                out.push_str("***\n");
            }
            NovelBlock::Paragraph { runs, .. } => {
                out.push_str(&serialize_md_inline_runs(runs));
                out.push('\n');
            }
            NovelBlock::BlockQuote { runs, .. } => {
                out.push_str("> ");
                out.push_str(&serialize_md_inline_runs(runs));
                out.push('\n');
            }
            NovelBlock::Boneyard { text, .. } => {
                out.push_str("<!-- boneyard\n");
                out.push_str(text.trim_end());
                out.push_str("\n-->\n");
            }
        }
    }

    out
}

fn has_metadata(m: &NovelMetadata) -> bool {
    !m.title.is_empty()
        || !m.subtitle.is_empty()
        || !m.author.is_empty()
        || !m.surname.is_empty()
        || !m.draft_date.is_empty()
        || m.target_words.is_some()
        || !m.cover_style.is_empty()
        || !m.cover_bg.is_empty()
        || !m.cover_text.is_empty()
        || !m.cover_accent.is_empty()
        || !m.cover_image.is_empty()
        || !m.extra.is_empty()
}

fn quote_yaml_if_needed(v: &str) -> String {
    if v.contains(':') || v.contains('#') || v.starts_with('"') {
        format!("\"{}\"", v.replace('"', "\\\""))
    } else {
        v.to_string()
    }
}

pub fn serialize_md_inline_runs(runs: &[InlineRun]) -> String {
    let mut out = String::new();
    for run in runs {
        match run {
            InlineRun::Note { text } => {
                out.push_str(&format!("<!-- note: {} -->", text.trim()));
            }
            InlineRun::Text {
                text,
                bold,
                italic,
                underline,
                strike,
            } => {
                if text.is_empty() {
                    continue;
                }
                let mut prefix = String::new();
                let mut suffix = String::new();
                if *underline {
                    prefix.push_str("<u>");
                    suffix.insert_str(0, "</u>");
                }
                if *strike {
                    prefix.push_str("~~");
                    suffix.insert_str(0, "~~");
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
