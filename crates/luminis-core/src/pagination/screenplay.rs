use serde::{Deserialize, Serialize};

use crate::model::{
    runs_plain_text, DualColumnBlock, InlineRun, PaperSize, ScreenplayBlock, ScreenplayDoc,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ScreenplayElementKind {
    SceneHeading,
    Action,
    Character,
    Parenthetical,
    Dialogue,
    Transition,
    Centered,
    Lyric,
    More,
    ContdCharacter,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct StyledSpan {
    pub text: String,
    pub bold: bool,
    pub italic: bool,
    pub underline: bool,
    pub strike: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ScreenplayLine {
    pub block_id: String,
    pub kind: ScreenplayElementKind,
    pub spans: Vec<StyledSpan>,
    pub scene_number: Option<String>,
    pub dual_column: Option<u8>, // 0 = left, 1 = right
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DualRow {
    pub block_id: String,
    pub left: Vec<ScreenplayLine>,
    pub right: Vec<ScreenplayLine>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "row_type", rename_all = "snake_case")]
pub enum PageRow {
    Single { line: ScreenplayLine },
    Dual { dual: DualRow },
    Blank,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ScreenplayPage {
    pub page_number: usize,
    pub rows: Vec<PageRow>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BlockPageSpan {
    pub block_id: String,
    pub start_page: usize,
    pub end_page: usize,
    pub line_count: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PaginatedScreenplay {
    pub paper_size: PaperSize,
    pub pages: Vec<ScreenplayPage>,
    pub total_pages: usize,
    pub est_runtime_minutes: usize,
    pub block_page_map: Vec<BlockPageSpan>,
}

pub fn max_lines_for_paper(paper: PaperSize) -> usize {
    match paper {
        PaperSize::UsLetter => 54,
        PaperSize::A4 => 58,
    }
}

pub fn wrap_width_for_kind(kind: ScreenplayElementKind, is_dual: bool) -> usize {
    if is_dual {
        return match kind {
            ScreenplayElementKind::Character | ScreenplayElementKind::ContdCharacter => 20,
            ScreenplayElementKind::Parenthetical => 20,
            _ => 25,
        };
    }
    match kind {
        ScreenplayElementKind::SceneHeading => 60,
        ScreenplayElementKind::Action => 60,
        ScreenplayElementKind::Character | ScreenplayElementKind::ContdCharacter => 38,
        ScreenplayElementKind::Parenthetical => 25,
        ScreenplayElementKind::Dialogue => 35,
        ScreenplayElementKind::Transition => 20,
        ScreenplayElementKind::Centered => 58,
        ScreenplayElementKind::Lyric => 35,
        ScreenplayElementKind::More => 35,
    }
}

#[derive(Clone)]
struct LogicalUnit {
    block_id: String,
    kind: ScreenplayElementKind,
    lines: Vec<Vec<StyledSpan>>,
    scene_number: Option<String>,
    space_before: usize,
}

#[derive(Clone)]
enum RenderItem {
    Unit(LogicalUnit),
    SpeechGroup {
        character: LogicalUnit,
        parts: Vec<LogicalUnit>,
    },
    Dual {
        block_id: String,
        left: Vec<ScreenplayLine>,
        right: Vec<ScreenplayLine>,
        space_before: usize,
    },
    ExplicitPageBreak,
}

pub fn paginate_screenplay(
    doc: &ScreenplayDoc,
    paper: PaperSize,
    auto_contd: bool,
) -> PaginatedScreenplay {
    paginate_screenplay_with_options(doc, paper, auto_contd, true)
}

pub fn paginate_screenplay_with_options(
    doc: &ScreenplayDoc,
    paper: PaperSize,
    auto_contd: bool,
    show_more_contd: bool,
) -> PaginatedScreenplay {
    let items = build_render_items(doc, auto_contd);
    let max_lines = max_lines_for_paper(paper);

    let mut pages: Vec<ScreenplayPage> = Vec::new();
    let mut current_rows: Vec<PageRow> = Vec::new();
    let mut block_spans: std::collections::HashMap<String, (usize, usize, usize)> =
        std::collections::HashMap::new();

    let flush_page = |pages: &mut Vec<ScreenplayPage>, current_rows: &mut Vec<PageRow>| {
        // Trim trailing blank rows
        while matches!(current_rows.last(), Some(PageRow::Blank)) {
            current_rows.pop();
        }
        let page_num = pages.len() + 1;
        pages.push(ScreenplayPage {
            page_number: page_num,
            rows: std::mem::take(current_rows),
        });
    };

    let record_span = |map: &mut std::collections::HashMap<String, (usize, usize, usize)>,
                       id: &str,
                       page_num: usize,
                       lines: usize| {
        map.entry(id.to_string())
            .and_modify(|e| {
                e.0 = e.0.min(page_num);
                e.1 = e.1.max(page_num);
                e.2 += lines;
            })
            .or_insert((page_num, page_num, lines));
    };

    let mut idx = 0;
    while idx < items.len() {
        match &items[idx] {
            RenderItem::ExplicitPageBreak => {
                if !current_rows.is_empty() {
                    flush_page(&mut pages, &mut current_rows);
                }
                idx += 1;
            }
            RenderItem::Dual {
                block_id,
                left,
                right,
                space_before,
            } => {
                let height = left.len().max(right.len());
                let sb = if current_rows.is_empty() {
                    0
                } else {
                    *space_before
                };
                if current_rows.len() + sb + height > max_lines && !current_rows.is_empty() {
                    flush_page(&mut pages, &mut current_rows);
                }
                if !current_rows.is_empty() {
                    for _ in 0..*space_before {
                        current_rows.push(PageRow::Blank);
                    }
                }
                let page_num = pages.len() + 1;
                current_rows.push(PageRow::Dual {
                    dual: DualRow {
                        block_id: block_id.clone(),
                        left: left.clone(),
                        right: right.clone(),
                    },
                });
                // Reserve remaining lines of dual row visually for line count tracking
                for _ in 1..height {
                    current_rows.push(PageRow::Blank);
                }
                record_span(&mut block_spans, block_id, page_num, height);
                idx += 1;
            }
            RenderItem::Unit(unit) => {
                let sb = if current_rows.is_empty() {
                    0
                } else {
                    unit.space_before
                };
                let needed = sb + unit.lines.len();

                // Widow/orphan: SceneHeading must stay with at least 2 lines of the following item
                let keep_extra = if unit.kind == ScreenplayElementKind::SceneHeading {
                    next_item_min_keep(items.get(idx + 1))
                } else {
                    0
                };

                if current_rows.len() + needed + keep_extra > max_lines && !current_rows.is_empty()
                {
                    flush_page(&mut pages, &mut current_rows);
                }

                if !current_rows.is_empty() {
                    for _ in 0..unit.space_before {
                        current_rows.push(PageRow::Blank);
                    }
                }

                let is_first = true;
                let mut line_idx = 0;
                while line_idx < unit.lines.len() {
                    if current_rows.len() >= max_lines {
                        flush_page(&mut pages, &mut current_rows);
                    }
                    let page_num = pages.len() + 1;
                    current_rows.push(PageRow::Single {
                        line: ScreenplayLine {
                            block_id: unit.block_id.clone(),
                            kind: unit.kind,
                            spans: unit.lines[line_idx].clone(),
                            scene_number: if is_first && line_idx == 0 {
                                unit.scene_number.clone()
                            } else {
                                None
                            },
                            dual_column: None,
                        },
                    });
                    record_span(&mut block_spans, &unit.block_id, page_num, 1);
                    line_idx += 1;
                }
                idx += 1;
            }
            RenderItem::SpeechGroup { character, parts } => {
                let sb = if current_rows.is_empty() {
                    0
                } else {
                    character.space_before
                };

                // Minimum to start speech on current page:
                // Character (1 line) + first 2 lines of dialogue (or parenthetical + 2 dialogue lines)
                let min_start_lines = compute_speech_min_start(character, parts);
                if current_rows.len() + sb + min_start_lines > max_lines
                    && !current_rows.is_empty()
                {
                    flush_page(&mut pages, &mut current_rows);
                }

                if !current_rows.is_empty() {
                    for _ in 0..character.space_before {
                        current_rows.push(PageRow::Blank);
                    }
                }

                // Emit Character line
                let page_num = pages.len() + 1;
                for spans in &character.lines {
                    current_rows.push(PageRow::Single {
                        line: ScreenplayLine {
                            block_id: character.block_id.clone(),
                            kind: character.kind,
                            spans: spans.clone(),
                            scene_number: None,
                            dual_column: None,
                        },
                    });
                    record_span(&mut block_spans, &character.block_id, page_num, 1);
                }

                let char_base_name = spans_plain(&character.lines[0]);
                let contd_header = make_contd_header(&char_base_name);

                // Emit parts (parenthetical / dialogue), splitting dialogue with (MORE)/(CONT'D) if needed
                let mut part_i = 0;
                while part_i < parts.len() {
                    let part = &parts[part_i];
                    if part.kind == ScreenplayElementKind::Parenthetical {
                        // Parenthetical needs room for itself + 1 line of following dialogue (+1 for MORE if splitting)
                        let needed_here = part.lines.len() + 1;
                        if current_rows.len() + needed_here > max_lines && !current_rows.is_empty()
                        {
                            if show_more_contd {
                                current_rows.push(PageRow::Single {
                                    line: ScreenplayLine {
                                        block_id: part.block_id.clone(),
                                        kind: ScreenplayElementKind::More,
                                        spans: vec![StyledSpan {
                                            text: "(MORE)".to_string(),
                                            bold: false,
                                            italic: false,
                                            underline: false,
                                            strike: false,
                                        }],
                                        scene_number: None,
                                        dual_column: None,
                                    },
                                });
                            }
                            flush_page(&mut pages, &mut current_rows);
                            if show_more_contd {
                                let next_p = pages.len() + 1;
                                current_rows.push(PageRow::Single {
                                    line: ScreenplayLine {
                                        block_id: character.block_id.clone(),
                                        kind: ScreenplayElementKind::ContdCharacter,
                                        spans: vec![StyledSpan {
                                            text: contd_header.clone(),
                                            bold: false,
                                            italic: false,
                                            underline: false,
                                            strike: false,
                                        }],
                                        scene_number: None,
                                        dual_column: None,
                                    },
                                });
                                record_span(&mut block_spans, &character.block_id, next_p, 1);
                            }
                        }
                        let pnum = pages.len() + 1;
                        for spans in &part.lines {
                            current_rows.push(PageRow::Single {
                                line: ScreenplayLine {
                                    block_id: part.block_id.clone(),
                                    kind: part.kind,
                                    spans: spans.clone(),
                                    scene_number: None,
                                    dual_column: None,
                                },
                            });
                            record_span(&mut block_spans, &part.block_id, pnum, 1);
                        }
                    } else {
                        // Dialogue lines: leave 1 line at bottom for (MORE) if splitting
                        let mut l_idx = 0;
                        while l_idx < part.lines.len() {
                            let remaining_in_part = part.lines.len() - l_idx;
                            let has_more_parts = part_i + 1 < parts.len();
                            let space_left = max_lines.saturating_sub(current_rows.len());

                            if remaining_in_part > space_left
                                || (remaining_in_part == space_left && has_more_parts)
                            {
                                let reserve = if show_more_contd { 1 } else { 0 };
                                if space_left <= reserve && !current_rows.is_empty() {
                                    if show_more_contd {
                                        current_rows.push(PageRow::Single {
                                            line: ScreenplayLine {
                                                block_id: part.block_id.clone(),
                                                kind: ScreenplayElementKind::More,
                                                spans: vec![StyledSpan {
                                                    text: "(MORE)".to_string(),
                                                    bold: false,
                                                    italic: false,
                                                    underline: false,
                                                    strike: false,
                                                }],
                                                scene_number: None,
                                                dual_column: None,
                                            },
                                        });
                                    }
                                    flush_page(&mut pages, &mut current_rows);
                                    if show_more_contd {
                                        current_rows.push(PageRow::Single {
                                            line: ScreenplayLine {
                                                block_id: character.block_id.clone(),
                                                kind: ScreenplayElementKind::ContdCharacter,
                                                spans: vec![StyledSpan {
                                                    text: contd_header.clone(),
                                                    bold: false,
                                                    italic: false,
                                                    underline: false,
                                                    strike: false,
                                                }],
                                                scene_number: None,
                                                dual_column: None,
                                            },
                                        });
                                    }
                                } else {
                                    while current_rows.len() + reserve < max_lines
                                        && l_idx < part.lines.len()
                                    {
                                        let pnum = pages.len() + 1;
                                        current_rows.push(PageRow::Single {
                                            line: ScreenplayLine {
                                                block_id: part.block_id.clone(),
                                                kind: part.kind,
                                                spans: part.lines[l_idx].clone(),
                                                scene_number: None,
                                                dual_column: None,
                                            },
                                        });
                                        record_span(&mut block_spans, &part.block_id, pnum, 1);
                                        l_idx += 1;
                                    }
                                    if show_more_contd {
                                        current_rows.push(PageRow::Single {
                                            line: ScreenplayLine {
                                                block_id: part.block_id.clone(),
                                                kind: ScreenplayElementKind::More,
                                                spans: vec![StyledSpan {
                                                    text: "(MORE)".to_string(),
                                                    bold: false,
                                                    italic: false,
                                                    underline: false,
                                                    strike: false,
                                                }],
                                                scene_number: None,
                                                dual_column: None,
                                            },
                                        });
                                    }
                                    flush_page(&mut pages, &mut current_rows);
                                    if show_more_contd {
                                        current_rows.push(PageRow::Single {
                                            line: ScreenplayLine {
                                                block_id: character.block_id.clone(),
                                                kind: ScreenplayElementKind::ContdCharacter,
                                                spans: vec![StyledSpan {
                                                    text: contd_header.clone(),
                                                    bold: false,
                                                    italic: false,
                                                    underline: false,
                                                    strike: false,
                                                }],
                                                scene_number: None,
                                                dual_column: None,
                                            },
                                        });
                                    }
                                    continue;
                                }
                            }

                            let pnum = pages.len() + 1;
                            current_rows.push(PageRow::Single {
                                line: ScreenplayLine {
                                    block_id: part.block_id.clone(),
                                    kind: part.kind,
                                    spans: part.lines[l_idx].clone(),
                                    scene_number: None,
                                    dual_column: None,
                                },
                            });
                            record_span(&mut block_spans, &part.block_id, pnum, 1);
                            l_idx += 1;
                        }
                    }
                    part_i += 1;
                }

                idx += 1;
            }
        }
    }

    if !current_rows.is_empty() || pages.is_empty() {
        flush_page(&mut pages, &mut current_rows);
    }

    let total_pages = pages.len();
    let mut block_page_map: Vec<BlockPageSpan> = block_spans
        .into_iter()
        .map(|(block_id, (start_page, end_page, line_count))| BlockPageSpan {
            block_id,
            start_page,
            end_page,
            line_count,
        })
        .collect();
    block_page_map.sort_by_key(|b| b.start_page);

    PaginatedScreenplay {
        paper_size: paper,
        pages,
        total_pages,
        est_runtime_minutes: total_pages,
        block_page_map,
    }
}

fn next_item_min_keep(next: Option<&RenderItem>) -> usize {
    match next {
        Some(RenderItem::Unit(u)) => u.space_before + u.lines.len().min(2),
        Some(RenderItem::SpeechGroup { character, parts }) => {
            character.space_before + compute_speech_min_start(character, parts)
        }
        Some(RenderItem::Dual {
            left,
            right,
            space_before,
            ..
        }) => space_before + left.len().max(right.len()).min(3),
        _ => 0,
    }
}

fn compute_speech_min_start(character: &LogicalUnit, parts: &[LogicalUnit]) -> usize {
    let mut total = character.lines.len();
    for p in parts {
        if p.kind == ScreenplayElementKind::Parenthetical {
            total += p.lines.len();
        } else {
            total += p.lines.len().min(2);
            break;
        }
    }
    total
}

fn make_contd_header(raw_header: &str) -> String {
    let upper = raw_header.trim();
    if upper.ends_with("(CONT'D)") {
        upper.to_string()
    } else if let Some(idx) = upper.find('(') {
        let base = upper[..idx].trim();
        format!("{} (CONT'D)", base)
    } else {
        format!("{} (CONT'D)", upper)
    }
}

fn build_render_items(doc: &ScreenplayDoc, auto_contd: bool) -> Vec<RenderItem> {
    let mut items: Vec<RenderItem> = Vec::new();
    let mut last_speaker_in_scene: Option<String> = None;
    let mut intervened_since_last_speaker = false;

    let mut i = 0;
    while i < doc.blocks.len() {
        match &doc.blocks[i] {
            ScreenplayBlock::Section { .. }
            | ScreenplayBlock::Synopsis { .. }
            | ScreenplayBlock::Boneyard { .. } => {
                // Non-printing in standard script pages
                i += 1;
            }
            ScreenplayBlock::PageBreak { .. } => {
                items.push(RenderItem::ExplicitPageBreak);
                i += 1;
            }
            ScreenplayBlock::SceneHeading {
                id,
                runs,
                scene_number,
                ..
            } => {
                last_speaker_in_scene = None;
                intervened_since_last_speaker = false;
                let wrapped = wrap_runs(
                    runs,
                    wrap_width_for_kind(ScreenplayElementKind::SceneHeading, false),
                    true,
                );
                items.push(RenderItem::Unit(LogicalUnit {
                    block_id: id.clone(),
                    kind: ScreenplayElementKind::SceneHeading,
                    lines: wrapped,
                    scene_number: scene_number.clone(),
                    space_before: 2,
                }));
                i += 1;
            }
            ScreenplayBlock::Action { id, runs, .. } => {
                if last_speaker_in_scene.is_some() {
                    intervened_since_last_speaker = true;
                }
                let wrapped = wrap_runs(
                    runs,
                    wrap_width_for_kind(ScreenplayElementKind::Action, false),
                    false,
                );
                items.push(RenderItem::Unit(LogicalUnit {
                    block_id: id.clone(),
                    kind: ScreenplayElementKind::Action,
                    lines: wrapped,
                    scene_number: None,
                    space_before: 1,
                }));
                i += 1;
            }
            ScreenplayBlock::Transition { id, runs, .. } => {
                if last_speaker_in_scene.is_some() {
                    intervened_since_last_speaker = true;
                }
                let wrapped = wrap_runs(
                    runs,
                    wrap_width_for_kind(ScreenplayElementKind::Transition, false),
                    true,
                );
                items.push(RenderItem::Unit(LogicalUnit {
                    block_id: id.clone(),
                    kind: ScreenplayElementKind::Transition,
                    lines: wrapped,
                    scene_number: None,
                    space_before: 1,
                }));
                i += 1;
            }
            ScreenplayBlock::Centered { id, runs } => {
                let wrapped = wrap_runs(
                    runs,
                    wrap_width_for_kind(ScreenplayElementKind::Centered, false),
                    false,
                );
                items.push(RenderItem::Unit(LogicalUnit {
                    block_id: id.clone(),
                    kind: ScreenplayElementKind::Centered,
                    lines: wrapped,
                    scene_number: None,
                    space_before: 1,
                }));
                i += 1;
            }
            ScreenplayBlock::Lyric { id, runs } => {
                let wrapped = wrap_runs(
                    runs,
                    wrap_width_for_kind(ScreenplayElementKind::Lyric, false),
                    false,
                );
                items.push(RenderItem::Unit(LogicalUnit {
                    block_id: id.clone(),
                    kind: ScreenplayElementKind::Lyric,
                    lines: wrapped,
                    scene_number: None,
                    space_before: 1,
                }));
                i += 1;
            }
            ScreenplayBlock::Character {
                id,
                name,
                extension,
                ..
            } => {
                let canonical = name.trim().to_ascii_uppercase();
                let should_add_contd = auto_contd
                    && extension.is_none()
                    && intervened_since_last_speaker
                    && last_speaker_in_scene.as_deref() == Some(canonical.as_str());

                let display_char = if let Some(ext) = extension {
                    format!("{} ({})", canonical, ext.trim().to_ascii_uppercase())
                } else if should_add_contd {
                    format!("{} (CONT'D)", canonical)
                } else {
                    canonical.clone()
                };

                last_speaker_in_scene = Some(canonical);
                intervened_since_last_speaker = false;

                let char_unit = LogicalUnit {
                    block_id: id.clone(),
                    kind: ScreenplayElementKind::Character,
                    lines: wrap_plain_text(
                        &display_char,
                        wrap_width_for_kind(ScreenplayElementKind::Character, false),
                    ),
                    scene_number: None,
                    space_before: 1,
                };

                let mut parts = Vec::new();
                i += 1;
                while i < doc.blocks.len() {
                    match &doc.blocks[i] {
                        ScreenplayBlock::Parenthetical { id, runs } => {
                            let plain = runs_plain_text(runs);
                            let formatted = if plain.trim().starts_with('(') {
                                runs.clone()
                            } else {
                                vec![InlineRun::plain(format!("({})", plain.trim()))]
                            };
                            parts.push(LogicalUnit {
                                block_id: id.clone(),
                                kind: ScreenplayElementKind::Parenthetical,
                                lines: wrap_runs(
                                    &formatted,
                                    wrap_width_for_kind(ScreenplayElementKind::Parenthetical, false),
                                    false,
                                ),
                                scene_number: None,
                                space_before: 0,
                            });
                            i += 1;
                        }
                        ScreenplayBlock::Dialogue { id, runs } => {
                            parts.push(LogicalUnit {
                                block_id: id.clone(),
                                kind: ScreenplayElementKind::Dialogue,
                                lines: wrap_runs(
                                    runs,
                                    wrap_width_for_kind(ScreenplayElementKind::Dialogue, false),
                                    false,
                                ),
                                scene_number: None,
                                space_before: 0,
                            });
                            i += 1;
                        }
                        _ => break,
                    }
                }

                if parts.is_empty() {
                    items.push(RenderItem::Unit(char_unit));
                } else {
                    items.push(RenderItem::SpeechGroup {
                        character: char_unit,
                        parts,
                    });
                }
            }
            ScreenplayBlock::Parenthetical { id, runs } => {
                items.push(RenderItem::Unit(LogicalUnit {
                    block_id: id.clone(),
                    kind: ScreenplayElementKind::Parenthetical,
                    lines: wrap_runs(
                        runs,
                        wrap_width_for_kind(ScreenplayElementKind::Parenthetical, false),
                        false,
                    ),
                    scene_number: None,
                    space_before: 0,
                }));
                i += 1;
            }
            ScreenplayBlock::Dialogue { id, runs } => {
                items.push(RenderItem::Unit(LogicalUnit {
                    block_id: id.clone(),
                    kind: ScreenplayElementKind::Dialogue,
                    lines: wrap_runs(
                        runs,
                        wrap_width_for_kind(ScreenplayElementKind::Dialogue, false),
                        false,
                    ),
                    scene_number: None,
                    space_before: 0,
                }));
                i += 1;
            }
            ScreenplayBlock::DualDialogue { id, left, right } => {
                last_speaker_in_scene = None;
                intervened_since_last_speaker = false;
                let left_lines = build_dual_column_lines(left, 0);
                let right_lines = build_dual_column_lines(right, 1);
                items.push(RenderItem::Dual {
                    block_id: id.clone(),
                    left: left_lines,
                    right: right_lines,
                    space_before: 1,
                });
                i += 1;
            }
        }
    }

    items
}

fn build_dual_column_lines(col: &[DualColumnBlock], col_idx: u8) -> Vec<ScreenplayLine> {
    let mut out = Vec::new();
    for b in col {
        match b {
            DualColumnBlock::Character {
                id,
                name,
                extension,
                ..
            } => {
                let header = if let Some(ext) = extension {
                    format!(
                        "{} ({})",
                        name.trim().to_ascii_uppercase(),
                        ext.trim().to_ascii_uppercase()
                    )
                } else {
                    name.trim().to_ascii_uppercase()
                };
                for spans in wrap_plain_text(
                    &header,
                    wrap_width_for_kind(ScreenplayElementKind::Character, true),
                ) {
                    out.push(ScreenplayLine {
                        block_id: id.clone(),
                        kind: ScreenplayElementKind::Character,
                        spans,
                        scene_number: None,
                        dual_column: Some(col_idx),
                    });
                }
            }
            DualColumnBlock::Parenthetical { id, runs } => {
                for spans in wrap_runs(
                    runs,
                    wrap_width_for_kind(ScreenplayElementKind::Parenthetical, true),
                    false,
                ) {
                    out.push(ScreenplayLine {
                        block_id: id.clone(),
                        kind: ScreenplayElementKind::Parenthetical,
                        spans,
                        scene_number: None,
                        dual_column: Some(col_idx),
                    });
                }
            }
            DualColumnBlock::Dialogue { id, runs } => {
                for spans in wrap_runs(
                    runs,
                    wrap_width_for_kind(ScreenplayElementKind::Dialogue, true),
                    false,
                ) {
                    out.push(ScreenplayLine {
                        block_id: id.clone(),
                        kind: ScreenplayElementKind::Dialogue,
                        spans,
                        scene_number: None,
                        dual_column: Some(col_idx),
                    });
                }
            }
        }
    }
    out
}

fn wrap_plain_text(text: &str, max_cols: usize) -> Vec<Vec<StyledSpan>> {
    wrap_runs(&[InlineRun::plain(text)], max_cols, false)
}

/// Word-wraps styled inline runs cleanly across `max_cols` character columns (Courier Prime is monospaced).
pub fn wrap_runs(runs: &[InlineRun], max_cols: usize, force_upper: bool) -> Vec<Vec<StyledSpan>> {
    let max_cols = max_cols.max(8);

    // Flatten into styled characters (skipping non-printing InlineRun::Note)
    let mut styled_chars: Vec<(char, bool, bool, bool, bool)> = Vec::new();
    for r in runs {
        if let InlineRun::Text {
            text,
            bold,
            italic,
            underline,
            strike,
        } = r
        {
            for ch in text.chars() {
                let out_ch = if force_upper {
                    ch.to_ascii_uppercase()
                } else {
                    ch
                };
                styled_chars.push((out_ch, *bold, *italic, *underline, *strike));
            }
        }
    }

    if styled_chars.is_empty() {
        return vec![vec![StyledSpan {
            text: String::new(),
            bold: false,
            italic: false,
            underline: false,
            strike: false,
        }]];
    }

    // Split on explicit newlines first, then word-wrap each hard line
    let mut lines: Vec<Vec<StyledSpan>> = Vec::new();
    let hard_lines: Vec<&[(char, bool, bool, bool, bool)]> =
        styled_chars.split(|c| c.0 == '\n').collect();

    for hard in hard_lines {
        if hard.is_empty() {
            lines.push(vec![StyledSpan {
                text: String::new(),
                bold: false,
                italic: false,
                underline: false,
                strike: false,
            }]);
            continue;
        }

        let mut start = 0;
        while start < hard.len() {
            if hard.len() - start <= max_cols {
                lines.push(chars_to_spans(&hard[start..]));
                break;
            }
            let end_limit = start + max_cols;
            // Find last whitespace at or before end_limit
            let mut break_at = None;
            for k in (start + 1..=end_limit).rev() {
                if hard[k - 1].0.is_whitespace() {
                    break_at = Some(k);
                    break;
                }
            }
            let slice_end = match break_at {
                Some(k) => k,
                None => end_limit,
            };
            // Trim trailing space on wrapped line
            let mut trimmed_end = slice_end;
            while trimmed_end > start && hard[trimmed_end - 1].0.is_whitespace() {
                trimmed_end -= 1;
            }
            lines.push(chars_to_spans(&hard[start..trimmed_end]));

            start = slice_end;
            while start < hard.len() && hard[start].0.is_whitespace() {
                start += 1;
            }
        }
    }

    lines
}

fn chars_to_spans(chars: &[(char, bool, bool, bool, bool)]) -> Vec<StyledSpan> {
    let mut spans: Vec<StyledSpan> = Vec::new();
    for &(ch, bold, italic, underline, strike) in chars {
        if let Some(last) = spans.last_mut() {
            if last.bold == bold
                && last.italic == italic
                && last.underline == underline
                && last.strike == strike
            {
                last.text.push(ch);
                continue;
            }
        }
        spans.push(StyledSpan {
            text: ch.to_string(),
            bold,
            italic,
            underline,
            strike,
        });
    }
    if spans.is_empty() {
        spans.push(StyledSpan {
            text: String::new(),
            bold: false,
            italic: false,
            underline: false,
            strike: false,
        });
    }
    spans
}

fn spans_plain(spans: &[StyledSpan]) -> String {
    let mut s = String::new();
    for sp in spans {
        s.push_str(&sp.text);
    }
    s
}
