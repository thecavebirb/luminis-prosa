use std::collections::{BTreeMap, HashSet};

use serde::{Deserialize, Serialize};

use crate::model::{
    count_words_in_runs, runs_plain_text, DualColumnBlock, InlineRun, NovelBlock, NovelDoc,
    ScreenplayBlock, ScreenplayDoc,
};
use crate::pagination::{max_lines_for_paper, PaginatedScreenplay};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ScreenplayOutlineItem {
    pub block_id: String,
    pub kind: String, // "section" | "scene"
    pub depth: u8,
    pub title: String,
    pub scene_number: Option<String>,
    pub page: usize,
    pub eighths: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ScreenplayCard {
    pub block_id: String,
    pub scene_number: Option<String>,
    pub heading: String,
    pub synopsis: String,
    pub page: usize,
    pub word_count: usize,
    pub int_ext: String,
    pub time_of_day: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CharacterStat {
    pub name: String,
    pub dialogue_blocks: usize,
    pub word_count: usize,
    pub scene_count: usize,
    pub percentage: f32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LocationStat {
    pub location: String,
    pub scene_count: usize,
    pub int_count: usize,
    pub ext_count: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DayNightStat {
    pub label: String,
    pub count: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NoteRef {
    pub block_id: String,
    pub context: String,
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EchoFinding {
    pub word: String,
    pub block_id: String,
    pub distance_words: usize,
    pub snippet: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ScreenplayReports {
    pub total_pages: usize,
    pub est_runtime_minutes: usize,
    pub total_words: usize,
    pub scene_count: usize,
    pub dialogue_ratio_pct: f32,
    pub outline: Vec<ScreenplayOutlineItem>,
    pub cards: Vec<ScreenplayCard>,
    pub characters: Vec<CharacterStat>,
    pub locations: Vec<LocationStat>,
    pub day_night: Vec<DayNightStat>,
    pub notes: Vec<NoteRef>,
    pub echoes: Vec<EchoFinding>,
}

pub fn build_screenplay_reports(
    doc: &ScreenplayDoc,
    paginated: &PaginatedScreenplay,
) -> ScreenplayReports {
    let page_by_block: BTreeMap<&str, (usize, usize)> = paginated
        .block_page_map
        .iter()
        .map(|s| (s.block_id.as_str(), (s.start_page, s.line_count)))
        .collect();
    let max_lines = max_lines_for_paper(paginated.paper_size).max(1);

    let mut outline: Vec<ScreenplayOutlineItem> = Vec::new();
    let mut cards: Vec<ScreenplayCard> = Vec::new();
    let mut notes: Vec<NoteRef> = Vec::new();
    let mut total_words: usize = 0;

    // Character tracking: name -> (dialogue_blocks, word_count, set of scene indices)
    let mut char_map: BTreeMap<String, (usize, usize, HashSet<usize>)> = BTreeMap::new();
    let mut total_dialogue_words: usize = 0;

    // Location tracking: location -> (scene_count, int_count, ext_count)
    let mut loc_map: BTreeMap<String, (usize, usize, usize)> = BTreeMap::new();
    let mut time_map: BTreeMap<String, usize> = BTreeMap::new();

    // First collect scene spans so we can compute eighths + synopses + words per scene
    let mut current_scene_idx: Option<usize> = None;
    let mut scene_lines: Vec<usize> = Vec::new();
    let mut scene_words: Vec<usize> = Vec::new();
    let mut pending_synopsis: Option<String> = None;

    for (idx, block) in doc.blocks.iter().enumerate() {
        let block_id = block.id().to_string();
        let (page, lines) = page_by_block.get(block_id.as_str()).copied().unwrap_or((1, 0));

        match block {
            ScreenplayBlock::Section { depth, text, .. } => {
                outline.push(ScreenplayOutlineItem {
                    block_id,
                    kind: "section".to_string(),
                    depth: *depth,
                    title: text.clone(),
                    scene_number: None,
                    page,
                    eighths: String::new(),
                });
            }
            ScreenplayBlock::Synopsis { text, .. } => {
                // Attach to current scene card if immediately inside a scene and no synopsis yet, else buffer for next scene
                if let Some(sc_idx) = current_scene_idx {
                    if cards[sc_idx].synopsis.is_empty() && idx > 0 {
                        if matches!(doc.blocks.get(idx - 1), Some(ScreenplayBlock::SceneHeading { .. })) {
                            cards[sc_idx].synopsis = text.clone();
                            continue;
                        }
                    }
                }
                pending_synopsis = Some(text.clone());
            }
            ScreenplayBlock::SceneHeading {
                runs, scene_number, ..
            } => {
                let heading = runs_plain_text(runs).trim().to_ascii_uppercase();
                let (int_ext, location, time_of_day) = parse_slugline(&heading);

                if !location.is_empty() {
                    let entry = loc_map.entry(location).or_insert((0, 0, 0));
                    entry.0 += 1;
                    if int_ext.contains("INT") {
                        entry.1 += 1;
                    }
                    if int_ext.contains("EXT") {
                        entry.2 += 1;
                    }
                }
                *time_map.entry(time_of_day.clone()).or_insert(0) += 1;

                let w = count_words_in_runs(runs);
                total_words += w;
                collect_notes(runs, &block_id, &heading, &mut notes);

                let syn = pending_synopsis.take().unwrap_or_default();
                let sc_idx = cards.len();
                current_scene_idx = Some(sc_idx);
                scene_lines.push(lines);
                scene_words.push(w);

                cards.push(ScreenplayCard {
                    block_id: block_id.clone(),
                    scene_number: scene_number.clone(),
                    heading: heading.clone(),
                    synopsis: syn,
                    page,
                    word_count: w,
                    int_ext,
                    time_of_day,
                });

                outline.push(ScreenplayOutlineItem {
                    block_id,
                    kind: "scene".to_string(),
                    depth: 0,
                    title: heading,
                    scene_number: scene_number.clone(),
                    page,
                    eighths: "1/8".to_string(),
                });
            }
            ScreenplayBlock::Action { runs, .. }
            | ScreenplayBlock::Transition { runs, .. }
            | ScreenplayBlock::Centered { runs, .. }
            | ScreenplayBlock::Lyric { runs, .. } => {
                let w = count_words_in_runs(runs);
                total_words += w;
                if let Some(sc_idx) = current_scene_idx {
                    scene_lines[sc_idx] += lines;
                    scene_words[sc_idx] += w;
                }
                let ctx = runs_plain_text(runs);
                collect_notes(runs, &block_id, &ctx, &mut notes);
            }
            ScreenplayBlock::Character { name, .. } => {
                let canon = name.trim().to_ascii_uppercase();
                let w = canon.split_whitespace().count();
                total_words += w;
                let entry = char_map.entry(canon).or_insert((0, 0, HashSet::new()));
                entry.0 += 1;
                if let Some(sc_idx) = current_scene_idx {
                    entry.2.insert(sc_idx);
                    scene_lines[sc_idx] += lines;
                }
            }
            ScreenplayBlock::Parenthetical { runs, .. } => {
                let w = count_words_in_runs(runs);
                total_words += w;
                if let Some(sc_idx) = current_scene_idx {
                    scene_lines[sc_idx] += lines;
                    scene_words[sc_idx] += w;
                }
                let ctx = runs_plain_text(runs);
                collect_notes(runs, &block_id, &ctx, &mut notes);
            }
            ScreenplayBlock::Dialogue { runs, .. } => {
                let w = count_words_in_runs(runs);
                total_words += w;
                total_dialogue_words += w;
                if let Some(sc_idx) = current_scene_idx {
                    scene_lines[sc_idx] += lines;
                    scene_words[sc_idx] += w;
                }
                // Attribute words to preceding Character block
                if let Some(prev_char) = find_preceding_character(&doc.blocks[..idx]) {
                    let entry = char_map
                        .entry(prev_char)
                        .or_insert((0, 0, HashSet::new()));
                    entry.1 += w;
                }
                let ctx = runs_plain_text(runs);
                collect_notes(runs, &block_id, &ctx, &mut notes);
            }
            ScreenplayBlock::DualDialogue { left, right, .. } => {
                if let Some(sc_idx) = current_scene_idx {
                    scene_lines[sc_idx] += lines;
                }
                for col in [left, right] {
                    let mut col_speaker: Option<String> = None;
                    for cb in col {
                        match cb {
                            DualColumnBlock::Character { name, .. } => {
                                let canon = name.trim().to_ascii_uppercase();
                                let entry = char_map
                                    .entry(canon.clone())
                                    .or_insert((0, 0, HashSet::new()));
                                entry.0 += 1;
                                if let Some(sc_idx) = current_scene_idx {
                                    entry.2.insert(sc_idx);
                                }
                                col_speaker = Some(canon);
                            }
                            DualColumnBlock::Parenthetical { runs, .. } => {
                                let w = count_words_in_runs(runs);
                                total_words += w;
                                collect_notes(runs, &block_id, &runs_plain_text(runs), &mut notes);
                            }
                            DualColumnBlock::Dialogue { runs, .. } => {
                                let w = count_words_in_runs(runs);
                                total_words += w;
                                total_dialogue_words += w;
                                if let Some(sc_idx) = current_scene_idx {
                                    scene_words[sc_idx] += w;
                                }
                                if let Some(sp) = &col_speaker {
                                    if let Some(entry) = char_map.get_mut(sp) {
                                        entry.1 += w;
                                    }
                                }
                                collect_notes(runs, &block_id, &runs_plain_text(runs), &mut notes);
                            }
                        }
                    }
                }
            }
            ScreenplayBlock::PageBreak { .. } | ScreenplayBlock::Boneyard { .. } => {}
        }
    }

    // Update scene word counts and eighths on outline + cards
    let mut outline_scene_i = 0;
    for item in &mut outline {
        if item.kind == "scene" {
            let l = scene_lines.get(outline_scene_i).copied().unwrap_or(1);
            item.eighths = format_eighths(l, max_lines);
            if let Some(card) = cards.get_mut(outline_scene_i) {
                card.word_count = scene_words.get(outline_scene_i).copied().unwrap_or(0);
            }
            outline_scene_i += 1;
        }
    }

    let mut characters: Vec<CharacterStat> = char_map
        .into_iter()
        .map(|(name, (dialogue_blocks, word_count, scenes))| {
            let percentage = if total_dialogue_words > 0 {
                (word_count as f32 / total_dialogue_words as f32) * 100.0
            } else {
                0.0
            };
            CharacterStat {
                name,
                dialogue_blocks,
                word_count,
                scene_count: scenes.len(),
                percentage: (percentage * 10.0).round() / 10.0,
            }
        })
        .collect();
    characters.sort_by(|a, b| b.word_count.cmp(&a.word_count));

    let mut locations: Vec<LocationStat> = loc_map
        .into_iter()
        .map(|(location, (scene_count, int_count, ext_count))| LocationStat {
            location,
            scene_count,
            int_count,
            ext_count,
        })
        .collect();
    locations.sort_by(|a, b| b.scene_count.cmp(&a.scene_count));

    let mut day_night: Vec<DayNightStat> = time_map
        .into_iter()
        .map(|(label, count)| DayNightStat { label, count })
        .collect();
    day_night.sort_by(|a, b| b.count.cmp(&a.count));

    let scene_count = cards.len();
    let dialogue_ratio_pct = if total_words > 0 {
        (((total_dialogue_words as f32 / total_words as f32) * 1000.0).round()) / 10.0
    } else {
        0.0
    };

    let mut prose_chunks: Vec<(String, String)> = Vec::new();
    for block in &doc.blocks {
        match block {
            ScreenplayBlock::Action { id, runs, .. }
            | ScreenplayBlock::Dialogue { id, runs, .. } => {
                prose_chunks.push((id.clone(), runs_plain_text(runs)));
            }
            _ => {}
        }
    }
    let echoes = detect_echoes(&prose_chunks, 45, 30);

    ScreenplayReports {
        total_pages: paginated.total_pages,
        est_runtime_minutes: paginated.est_runtime_minutes,
        total_words,
        scene_count,
        dialogue_ratio_pct,
        outline,
        cards,
        characters,
        locations,
        day_night,
        notes,
        echoes,
    }
}

fn find_preceding_character(prior: &[ScreenplayBlock]) -> Option<String> {
    for b in prior.iter().rev() {
        match b {
            ScreenplayBlock::Dialogue { .. } | ScreenplayBlock::Parenthetical { .. } => continue,
            ScreenplayBlock::Character { name, .. } => return Some(name.trim().to_ascii_uppercase()),
            _ => return None,
        }
    }
    None
}

fn format_eighths(lines: usize, max_lines: usize) -> String {
    let raw_eighths = ((lines as f32 / max_lines as f32) * 8.0).round().max(1.0) as usize;
    let whole = raw_eighths / 8;
    let rem = raw_eighths % 8;
    match (whole, rem) {
        (0, r) => format!("{r}/8"),
        (w, 0) => format!("{w}"),
        (w, r) => format!("{w} {r}/8"),
    }
}

fn parse_slugline(heading: &str) -> (String, String, String) {
    let trimmed = heading.trim();
    let mut int_ext = "OTHER".to_string();
    let mut rest = trimmed;

    for prefix in ["INT./EXT.", "INT/EXT.", "I/E.", "INT.", "EXT.", "EST."] {
        if let Some(after) = trimmed.strip_prefix(prefix) {
            int_ext = prefix.trim_end_matches('.').to_string();
            rest = after.trim();
            break;
        }
    }

    if let Some(dash) = rest.rfind(" - ") {
        let loc = rest[..dash].trim().to_string();
        let tod = rest[dash + 3..].trim().to_string();
        (
            int_ext,
            loc,
            if tod.is_empty() {
                "UNSPECIFIED".to_string()
            } else {
                tod
            },
        )
    } else {
        (int_ext, rest.to_string(), "UNSPECIFIED".to_string())
    }
}

fn collect_notes(runs: &[InlineRun], block_id: &str, context: &str, out: &mut Vec<NoteRef>) {
    let snippet: String = context.chars().take(48).collect();
    for r in runs {
        if let InlineRun::Note { text } = r {
            out.push(NoteRef {
                block_id: block_id.to_string(),
                context: snippet.clone(),
                text: text.clone(),
            });
        }
    }
}

// ---------- Novel Reports ----------

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NovelOutlineItem {
    pub block_id: String,
    pub kind: String, // "chapter" | "scene"
    pub title: String,
    pub word_count: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NovelCard {
    pub block_id: String,
    pub kind: String, // "chapter" | "scene"
    pub title: String,
    pub synopsis: String,
    pub preview: String,
    pub word_count: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct NovelReports {
    pub total_words: usize,
    pub est_reading_minutes: usize,
    pub chapter_count: usize,
    pub scene_count: usize,
    pub target_words: Option<u32>,
    pub target_progress_pct: Option<f32>,
    pub outline: Vec<NovelOutlineItem>,
    pub cards: Vec<NovelCard>,
    pub notes: Vec<NoteRef>,
    pub echoes: Vec<EchoFinding>,
}

pub fn build_novel_reports(doc: &NovelDoc) -> NovelReports {
    let mut outline: Vec<NovelOutlineItem> = Vec::new();
    let mut cards: Vec<NovelCard> = Vec::new();
    let mut notes: Vec<NoteRef> = Vec::new();
    let mut total_words: usize = 0;
    let mut chapter_count: usize = 0;
    let mut scene_count: usize = 0;

    let mut active_chapter_outline_idx: Option<usize> = None;
    let mut active_scene_outline_idx: Option<usize> = None;
    let mut active_card_idx: Option<usize> = None;

    for block in &doc.blocks {
        let block_id = block.id().to_string();
        match block {
            NovelBlock::ChapterHeading { text, synopsis, .. } => {
                chapter_count += 1;
                let w = text.split_whitespace().count();
                total_words += w;
                let o_idx = outline.len();
                outline.push(NovelOutlineItem {
                    block_id: block_id.clone(),
                    kind: "chapter".to_string(),
                    title: text.clone(),
                    word_count: 0,
                });
                active_chapter_outline_idx = Some(o_idx);
                active_scene_outline_idx = None;

                let c_idx = cards.len();
                cards.push(NovelCard {
                    block_id,
                    kind: "chapter".to_string(),
                    title: text.clone(),
                    synopsis: synopsis.clone().unwrap_or_default(),
                    preview: String::new(),
                    word_count: 0,
                });
                active_card_idx = Some(c_idx);
            }
            NovelBlock::SceneHeading { text, synopsis, .. } => {
                scene_count += 1;
                let w = text.split_whitespace().count();
                total_words += w;
                let o_idx = outline.len();
                outline.push(NovelOutlineItem {
                    block_id: block_id.clone(),
                    kind: "scene".to_string(),
                    title: text.clone(),
                    word_count: 0,
                });
                active_scene_outline_idx = Some(o_idx);

                let c_idx = cards.len();
                cards.push(NovelCard {
                    block_id,
                    kind: "scene".to_string(),
                    title: text.clone(),
                    synopsis: synopsis.clone().unwrap_or_default(),
                    preview: String::new(),
                    word_count: 0,
                });
                active_card_idx = Some(c_idx);
            }
            NovelBlock::SceneBreak { .. } | NovelBlock::Boneyard { .. } => {}
            NovelBlock::Paragraph { runs, .. } | NovelBlock::BlockQuote { runs, .. } => {
                let w = count_words_in_runs(runs);
                total_words += w;
                if let Some(ci) = active_chapter_outline_idx {
                    outline[ci].word_count += w;
                }
                if let Some(si) = active_scene_outline_idx {
                    outline[si].word_count += w;
                }
                if let Some(card_i) = active_card_idx {
                    cards[card_i].word_count += w;
                    if cards[card_i].preview.is_empty() {
                        let plain = runs_plain_text(runs);
                        cards[card_i].preview = plain.chars().take(120).collect();
                    }
                }
                collect_notes(runs, &block_id, &runs_plain_text(runs), &mut notes);
            }
        }
    }

    let est_reading_minutes = (total_words + 249) / 250;
    let target_progress_pct = doc.metadata.target_words.map(|target| {
        if target == 0 {
            0.0
        } else {
            ((total_words as f32 / target as f32) * 1000.0).round() / 10.0
        }
    });

    let mut prose_chunks: Vec<(String, String)> = Vec::new();
    for block in &doc.blocks {
        match block {
            NovelBlock::Paragraph { id, runs } | NovelBlock::BlockQuote { id, runs } => {
                prose_chunks.push((id.clone(), runs_plain_text(runs)));
            }
            _ => {}
        }
    }
    let echoes = detect_echoes(&prose_chunks, 45, 30);

    NovelReports {
        total_words,
        est_reading_minutes,
        chapter_count,
        scene_count,
        target_words: doc.metadata.target_words,
        target_progress_pct,
        outline,
        cards,
        notes,
        echoes,
    }
}

fn is_stopword(w: &str) -> bool {
    matches!(
        w,
        "about" | "above" | "after" | "again" | "against" | "could" | "every" | "first"
            | "found" | "great" | "house" | "other" | "place" | "right" | "should" | "since"
            | "small" | "still" | "their" | "there" | "these" | "thing" | "think" | "those"
            | "three" | "through" | "under" | "until" | "water" | "where" | "which" | "while"
            | "world" | "would" | "before" | "between" | "never" | "around" | "because"
            | "being" | "cannot" | "going" | "having" | "might" | "nothing" | "really"
            | "something" | "without"
    )
}

fn detect_echoes(
    chunks: &[(String, String)],
    window_words: usize,
    max_findings: usize,
) -> Vec<EchoFinding> {
    let mut last_seen: BTreeMap<String, usize> = BTreeMap::new();
    let mut findings: Vec<EchoFinding> = Vec::new();
    let mut word_pos: usize = 0;

    for (block_id, text) in chunks {
        let snippet: String = text.chars().take(64).collect();
        for raw in text.split_whitespace() {
            let cleaned: String = raw
                .chars()
                .filter(|c| c.is_alphabetic())
                .flat_map(|c| c.to_lowercase())
                .collect();
            if cleaned.len() >= 5 && !is_stopword(&cleaned) {
                if let Some(&prev_pos) = last_seen.get(&cleaned) {
                    let dist = word_pos.saturating_sub(prev_pos);
                    if dist > 0 && dist <= window_words {
                        findings.push(EchoFinding {
                            word: cleaned.clone(),
                            block_id: block_id.clone(),
                            distance_words: dist,
                            snippet: snippet.clone(),
                        });
                        if findings.len() >= max_findings {
                            return findings;
                        }
                    }
                }
                last_seen.insert(cleaned, word_pos);
            }
            word_pos += 1;
        }
    }

    findings
}
