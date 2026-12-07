use serde::{Deserialize, Serialize};

use crate::export::fonts::{measure_text_pt, FontFamily};
use crate::model::{InlineRun, NovelBlock, NovelDoc, NovelLayout};
use crate::pagination::screenplay::StyledSpan;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NovelLineKind {
    ChapterTitle,
    SceneHeading,
    SceneBreak,
    Body,
    BlockQuote,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct DropCapSpec {
    pub letter: String,
    pub font_size_pt: f32,
    pub width_pt: f32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct NovelLine {
    pub block_id: String,
    pub kind: NovelLineKind,
    pub spans: Vec<StyledSpan>,
    pub first_line_indent_pt: f32,
    pub y_offset_pt: f32,
    #[serde(default)]
    pub drop_cap: Option<DropCapSpec>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct NovelPage {
    pub page_number: usize,
    pub lines: Vec<NovelLine>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PaginatedNovel {
    pub layout: NovelLayout,
    pub page_width_pt: f32,
    pub page_height_pt: f32,
    pub margin_left_pt: f32,
    pub margin_right_pt: f32,
    pub margin_top_pt: f32,
    pub margin_bottom_pt: f32,
    pub font_size_pt: f32,
    pub pages: Vec<NovelPage>,
    pub total_pages: usize,
}

pub fn paginate_novel(doc: &NovelDoc, layout: NovelLayout) -> PaginatedNovel {
    let (page_w, page_h, ml, mr, mt, mb, font_size, line_h, family, indent_pt) = match layout {
        NovelLayout::Book | NovelLayout::Flow | NovelLayout::WebNovel => (
            432.0_f32, // 6 in
            648.0_f32, // 9 in
            54.0_f32,  // 0.75 in
            54.0_f32,
            58.0_f32,
            58.0_f32,
            11.0_f32,
            15.5_f32,
            FontFamily::Serif,
            18.0_f32,
        ),
        NovelLayout::Shunn | NovelLayout::ShortStory => (
            612.0_f32, // 8.5 in
            792.0_f32, // 11 in
            72.0_f32,  // 1 in
            72.0_f32,
            72.0_f32,
            72.0_f32,
            12.0_f32,
            24.0_f32, // double-spaced
            FontFamily::Courier,
            36.0_f32, // 0.5 in
        ),
    };

    let content_w = page_w - ml - mr;
    let content_h = page_h - mt - mb;

    let mut pages: Vec<NovelPage> = Vec::new();
    let mut cur_lines: Vec<NovelLine> = Vec::new();
    let mut cur_y: f32 = 0.0;
    let mut suppress_indent = true;
    let mut just_started_chapter = false;

    let flush_page = |pages: &mut Vec<NovelPage>, cur_lines: &mut Vec<NovelLine>, cur_y: &mut f32| {
        let page_num = pages.len() + 1;
        pages.push(NovelPage {
            page_number: page_num,
            lines: std::mem::take(cur_lines),
        });
        *cur_y = 0.0;
    };

    for block in &doc.blocks {
        match block {
            NovelBlock::ChapterHeading { id, text, .. } => {
                if !cur_lines.is_empty() {
                    flush_page(&mut pages, &mut cur_lines, &mut cur_y);
                }
                let chapter_font_size = match layout {
                    NovelLayout::Shunn | NovelLayout::ShortStory => font_size,
                    _ => 18.0,
                };
                cur_y = match layout {
                    NovelLayout::Shunn | NovelLayout::ShortStory => line_h * 4.0,
                    _ => 72.0,
                };
                let wrapped = wrap_proportional(
                    &[InlineRun::Text {
                        text: text.trim().to_string(),
                        bold: !matches!(layout, NovelLayout::Shunn | NovelLayout::ShortStory),
                        italic: false,
                        underline: false,
                        strike: false,
                    }],
                    family,
                    chapter_font_size,
                    content_w,
                );
                let step = match layout {
                    NovelLayout::Shunn | NovelLayout::ShortStory => line_h,
                    _ => 24.0,
                };
                for spans in wrapped {
                    if cur_y + step > content_h && !cur_lines.is_empty() {
                        flush_page(&mut pages, &mut cur_lines, &mut cur_y);
                    }
                    cur_lines.push(NovelLine {
                        block_id: id.clone(),
                        kind: NovelLineKind::ChapterTitle,
                        spans,
                        first_line_indent_pt: 0.0,
                        y_offset_pt: cur_y,
                        drop_cap: None,
                    });
                    cur_y += step;
                }
                cur_y += line_h * 1.2;
                suppress_indent = true;
                just_started_chapter = matches!(layout, NovelLayout::Book | NovelLayout::Flow);
            }
            NovelBlock::SceneHeading { id, text, .. } => {
                if cur_y + line_h * 3.0 > content_h && !cur_lines.is_empty() {
                    flush_page(&mut pages, &mut cur_lines, &mut cur_y);
                }
                if !cur_lines.is_empty() {
                    cur_y += line_h * 0.8;
                }
                let wrapped = wrap_proportional(
                    &[InlineRun::Text {
                        text: text.trim().to_string(),
                        bold: false,
                        italic: true,
                        underline: false,
                        strike: false,
                    }],
                    family,
                    font_size,
                    content_w,
                );
                for spans in wrapped {
                    cur_lines.push(NovelLine {
                        block_id: id.clone(),
                        kind: NovelLineKind::SceneHeading,
                        spans,
                        first_line_indent_pt: 0.0,
                        y_offset_pt: cur_y,
                        drop_cap: None,
                    });
                    cur_y += line_h;
                }
                cur_y += line_h * 0.4;
                suppress_indent = true;
                just_started_chapter = false;
            }
            NovelBlock::SceneBreak { id } => {
                if cur_y + line_h * 2.0 > content_h && !cur_lines.is_empty() {
                    flush_page(&mut pages, &mut cur_lines, &mut cur_y);
                } else if !cur_lines.is_empty() {
                    cur_y += line_h * 0.5;
                }
                let mark = match layout {
                    NovelLayout::Shunn | NovelLayout::ShortStory => "#",
                    _ => "* * *",
                };
                cur_lines.push(NovelLine {
                    block_id: id.clone(),
                    kind: NovelLineKind::SceneBreak,
                    spans: vec![StyledSpan {
                        text: mark.to_string(),
                        bold: false,
                        italic: false,
                        underline: false,
                        strike: false,
                    }],
                    first_line_indent_pt: 0.0,
                    y_offset_pt: cur_y,
                    drop_cap: None,
                });
                cur_y += line_h * 1.4;
                suppress_indent = true;
                just_started_chapter = false;
            }
            NovelBlock::Paragraph { id, runs } => {
                let first_indent = if suppress_indent { 0.0 } else { indent_pt };
                suppress_indent = false;

                if just_started_chapter && matches!(layout, NovelLayout::Book | NovelLayout::Flow) {
                    just_started_chapter = false;
                    if let Some((dc, remaining_runs)) = extract_drop_cap(runs) {
                        let drop_indent = dc.width_pt + 4.0;
                        let wrapped = wrap_proportional_with_indents(
                            &remaining_runs,
                            family,
                            font_size,
                            content_w,
                            drop_indent,
                            drop_indent,
                        );
                        for (li, spans) in wrapped.into_iter().enumerate() {
                            if cur_y + line_h > content_h && !cur_lines.is_empty() {
                                flush_page(&mut pages, &mut cur_lines, &mut cur_y);
                            }
                            cur_lines.push(NovelLine {
                                block_id: id.clone(),
                                kind: NovelLineKind::Body,
                                spans,
                                first_line_indent_pt: if li < 2 { drop_indent } else { 0.0 },
                                y_offset_pt: cur_y,
                                drop_cap: if li == 0 { Some(dc.clone()) } else { None },
                            });
                            cur_y += line_h;
                        }
                        continue;
                    }
                }
                just_started_chapter = false;

                let wrapped = wrap_proportional_with_indents(
                    runs,
                    family,
                    font_size,
                    content_w,
                    first_indent,
                    0.0,
                );
                for (li, spans) in wrapped.into_iter().enumerate() {
                    if cur_y + line_h > content_h && !cur_lines.is_empty() {
                        flush_page(&mut pages, &mut cur_lines, &mut cur_y);
                    }
                    cur_lines.push(NovelLine {
                        block_id: id.clone(),
                        kind: NovelLineKind::Body,
                        spans,
                        first_line_indent_pt: if li == 0 { first_indent } else { 0.0 },
                        y_offset_pt: cur_y,
                        drop_cap: None,
                    });
                    cur_y += line_h;
                }
            }
            NovelBlock::BlockQuote { id, runs } => {
                just_started_chapter = false;
                if !cur_lines.is_empty() {
                    cur_y += line_h * 0.4;
                }
                let wrapped = wrap_proportional(runs, family, font_size, content_w - 36.0);
                for spans in wrapped {
                    if cur_y + line_h > content_h && !cur_lines.is_empty() {
                        flush_page(&mut pages, &mut cur_lines, &mut cur_y);
                    }
                    cur_lines.push(NovelLine {
                        block_id: id.clone(),
                        kind: NovelLineKind::BlockQuote,
                        spans,
                        first_line_indent_pt: 24.0,
                        y_offset_pt: cur_y,
                        drop_cap: None,
                    });
                    cur_y += line_h;
                }
                cur_y += line_h * 0.4;
                suppress_indent = true;
            }
            NovelBlock::Boneyard { .. } => {}
        }
    }

    if !cur_lines.is_empty() || pages.is_empty() {
        flush_page(&mut pages, &mut cur_lines, &mut cur_y);
    }

    let total_pages = pages.len();
    PaginatedNovel {
        layout,
        page_width_pt: page_w,
        page_height_pt: page_h,
        margin_left_pt: ml,
        margin_right_pt: mr,
        margin_top_pt: mt,
        margin_bottom_pt: mb,
        font_size_pt: font_size,
        pages,
        total_pages,
    }
}

fn extract_drop_cap(runs: &[InlineRun]) -> Option<(DropCapSpec, Vec<InlineRun>)> {
    let mut out: Vec<InlineRun> = Vec::with_capacity(runs.len());
    let mut spec: Option<DropCapSpec> = None;

    for r in runs {
        if spec.is_none() {
            if let InlineRun::Text {
                text,
                bold,
                italic,
                underline,
                strike,
            } = r
            {
                let mut chars = text.char_indices();
                let mut first_idx = None;
                let mut first_ch = None;
                for (idx, ch) in &mut chars {
                    if !ch.is_whitespace() {
                        if ch.is_alphabetic() {
                            first_idx = Some(idx);
                            first_ch = Some(ch);
                        }
                        break;
                    }
                }
                if let (Some(idx), Some(ch)) = (first_idx, first_ch) {
                    let letter = ch.to_string();
                    let font_size_pt = 36.2;
                    let width_pt = measure_text_pt(FontFamily::Serif, false, false, font_size_pt, &letter);
                    spec = Some(DropCapSpec {
                        letter,
                        font_size_pt,
                        width_pt,
                    });
                    let after = &text[idx + ch.len_utf8()..];
                    if !after.is_empty() {
                        out.push(InlineRun::Text {
                            text: after.to_string(),
                            bold: *bold,
                            italic: *italic,
                            underline: *underline,
                            strike: *strike,
                        });
                    }
                    continue;
                }
                return None;
            }
        }
        out.push(r.clone());
    }

    spec.map(|s| (s, out))
}

fn wrap_proportional(
    runs: &[InlineRun],
    family: FontFamily,
    font_size: f32,
    max_width_pt: f32,
) -> Vec<Vec<StyledSpan>> {
    wrap_proportional_with_indents(runs, family, font_size, max_width_pt, 0.0, 0.0)
}

fn wrap_proportional_with_indents(
    runs: &[InlineRun],
    family: FontFamily,
    font_size: f32,
    max_width_pt: f32,
    first_indent_pt: f32,
    second_indent_pt: f32,
) -> Vec<Vec<StyledSpan>> {
    // Tokenize into words and spaces preserving style
    #[derive(Clone)]
    struct StyledWord {
        spans: Vec<StyledSpan>,
        is_space: bool,
        width_pt: f32,
    }

    let mut tokens: Vec<StyledWord> = Vec::new();
    let mut cur_word: Vec<StyledSpan> = Vec::new();
    let mut cur_w = 0.0_f32;

    let flush_word = |tokens: &mut Vec<StyledWord>, cur_word: &mut Vec<StyledSpan>, cur_w: &mut f32| {
        if !cur_word.is_empty() {
            tokens.push(StyledWord {
                spans: std::mem::take(cur_word),
                is_space: false,
                width_pt: *cur_w,
            });
            *cur_w = 0.0;
        }
    };

    for r in runs {
        if let InlineRun::Text {
            text,
            bold,
            italic,
            underline,
            strike,
        } = r
        {
            let mut seg = String::new();
            for ch in text.chars() {
                if ch.is_whitespace() {
                    if !seg.is_empty() {
                        let w = measure_text_pt(family, *bold, *italic, font_size, &seg);
                        cur_word.push(StyledSpan {
                            text: std::mem::take(&mut seg),
                            bold: *bold,
                            italic: *italic,
                            underline: *underline,
                            strike: *strike,
                        });
                        cur_w += w;
                    }
                    flush_word(&mut tokens, &mut cur_word, &mut cur_w);
                    let sw = measure_text_pt(family, *bold, *italic, font_size, " ");
                    tokens.push(StyledWord {
                        spans: vec![StyledSpan {
                            text: " ".to_string(),
                            bold: *bold,
                            italic: *italic,
                            underline: *underline,
                            strike: *strike,
                        }],
                        is_space: true,
                        width_pt: sw,
                    });
                } else {
                    seg.push(ch);
                }
            }
            if !seg.is_empty() {
                let w = measure_text_pt(family, *bold, *italic, font_size, &seg);
                cur_word.push(StyledSpan {
                    text: seg,
                    bold: *bold,
                    italic: *italic,
                    underline: *underline,
                    strike: *strike,
                });
                cur_w += w;
            }
        }
    }
    flush_word(&mut tokens, &mut cur_word, &mut cur_w);

    if tokens.is_empty() {
        return vec![vec![StyledSpan {
            text: String::new(),
            bold: false,
            italic: false,
            underline: false,
            strike: false,
        }]];
    }

    let mut lines: Vec<Vec<StyledSpan>> = Vec::new();
    let mut line_spans: Vec<StyledSpan> = Vec::new();
    let mut line_w: f32 = 0.0;
    let mut line_num: usize = 0;

    for tok in tokens {
        let cur_indent = if line_num == 0 {
            first_indent_pt
        } else if line_num == 1 {
            second_indent_pt
        } else {
            0.0
        };
        let limit = (max_width_pt - cur_indent).max(60.0);

        if tok.is_space && line_spans.is_empty() {
            continue;
        }

        if !tok.is_space && !line_spans.is_empty() && line_w + tok.width_pt > limit {
            while line_spans.last().is_some_and(|s| s.text == " ") {
                line_spans.pop();
            }
            lines.push(merge_adjacent_spans(std::mem::take(&mut line_spans)));
            line_w = 0.0;
            line_num += 1;
        }

        line_spans.extend(tok.spans);
        line_w += tok.width_pt;
    }

    while line_spans.last().is_some_and(|s| s.text == " ") {
        line_spans.pop();
    }
    if !line_spans.is_empty() || lines.is_empty() {
        lines.push(merge_adjacent_spans(line_spans));
    }

    lines
}

fn merge_adjacent_spans(input: Vec<StyledSpan>) -> Vec<StyledSpan> {
    let mut out: Vec<StyledSpan> = Vec::new();
    for sp in input {
        if sp.text.is_empty() {
            continue;
        }
        if let Some(last) = out.last_mut() {
            if last.bold == sp.bold
                && last.italic == sp.italic
                && last.underline == sp.underline
                && last.strike == sp.strike
            {
                last.text.push_str(&sp.text);
                continue;
            }
        }
        out.push(sp);
    }
    if out.is_empty() {
        out.push(StyledSpan {
            text: String::new(),
            bold: false,
            italic: false,
            underline: false,
            strike: false,
        });
    }
    out
}
