use crate::export::fonts::{measure_text_pt, FontFamily};
use crate::model::{PanelContainer, PanelFormat, PanelLineKind, PanelScriptDoc, PaperSize};
use crate::panel::strip_comic_page_prefix;

pub const PANEL_MARGIN_L: f32 = 68.0;
pub const PANEL_MARGIN_R: f32 = 68.0;
pub const PANEL_MARGIN_TOP: f32 = 72.0;
pub const PANEL_MARGIN_BOTTOM: f32 = 62.0;
pub const PANEL_BODY_SIZE: f32 = 11.0;
pub const PANEL_LINE_H: f32 = 15.0;

#[derive(Debug, Clone)]
pub enum PanelPageCmd {
    ScriptTitle { y: f32, text: String },
    PageHeading { y: f32, text: String },
    HookLine { y: f32, text: String },
    PanelFirstLine { y: f32, label: String, text: String },
    BodyLine { y: f32, text: String },
    ScrollGap { y: f32, label: String },
}

#[derive(Debug, Clone)]
pub struct PanelScriptStats {
    pub container_count: usize,
    pub panel_count: usize,
    pub balloon_count: usize,
    pub sfx_count: usize,
    pub word_count: usize,
}

#[derive(Debug, Clone)]
pub struct PaginatedPanelScript {
    pub page_w: f32,
    pub page_h: f32,
    pub running_header: String,
    pub pages: Vec<Vec<PanelPageCmd>>,
}

pub fn paper_dimensions_pt(paper: PaperSize) -> (f32, f32) {
    match paper {
        PaperSize::UsLetter => (612.0_f32, 792.0_f32),
        PaperSize::A4 => (595.28_f32, 841.89_f32),
    }
}

pub fn count_panel_stats(doc: &PanelScriptDoc) -> PanelScriptStats {
    let mut panel_count = 0usize;
    let mut balloon_count = 0usize;
    let mut sfx_count = 0usize;
    let mut word_count = 0usize;

    for c in &doc.containers {
        panel_count += c.panels.len();
        for p in &c.panels {
            word_count += p.visual.split_whitespace().count();
            for l in &p.lines {
                word_count += l.text.split_whitespace().count();
                if l.kind == PanelLineKind::Sfx {
                    sfx_count += 1;
                } else {
                    balloon_count += 1;
                }
            }
        }
    }

    PanelScriptStats {
        container_count: doc.containers.len(),
        panel_count,
        balloon_count,
        sfx_count,
        word_count,
    }
}

pub fn wrap_courier_text(
    text: &str,
    bold: bool,
    italic: bool,
    font_size: f32,
    first_max_w: f32,
    cont_max_w: f32,
) -> Vec<String> {
    let mut out = Vec::new();
    let mut is_first_overall = true;

    for raw_para in text.split('\n') {
        let trimmed = raw_para.trim();
        if trimmed.is_empty() {
            if !is_first_overall {
                out.push(String::new());
            }
            is_first_overall = false;
            continue;
        }

        let mut cur = String::new();
        for word in trimmed.split_whitespace() {
            let max_w = if is_first_overall {
                first_max_w
            } else {
                cont_max_w
            };
            let candidate = if cur.is_empty() {
                word.to_string()
            } else {
                format!("{cur} {word}")
            };
            let cand_w = measure_text_pt(FontFamily::Courier, bold, italic, font_size, &candidate);
            if cand_w <= max_w {
                cur = candidate;
            } else if cur.is_empty() {
                let mut seg = String::new();
                for ch in word.chars() {
                    let mut next = seg.clone();
                    next.push(ch);
                    let w = measure_text_pt(FontFamily::Courier, bold, italic, font_size, &next);
                    let limit = if is_first_overall {
                        first_max_w
                    } else {
                        cont_max_w
                    };
                    if w > limit && !seg.is_empty() {
                        out.push(seg);
                        is_first_overall = false;
                        seg = ch.to_string();
                    } else {
                        seg = next;
                    }
                }
                cur = seg;
            } else {
                out.push(cur);
                is_first_overall = false;
                cur = word.to_string();
            }
        }
        if !cur.is_empty() {
            out.push(cur);
            is_first_overall = false;
        }
    }

    if out.is_empty() {
        out.push(String::new());
    }
    out
}

pub fn format_porter_character_cue(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return "CHARACTER:".to_string();
    }
    if let Some((speaker, rest)) = trimmed.split_once(':') {
        let sp = speaker.trim().to_ascii_uppercase();
        let r = rest.trim();
        if r.is_empty() {
            format!("{sp}:")
        } else {
            format!("{sp}: {r}")
        }
    } else if let Some((speaker, paren)) = trimmed.split_once('(') {
        let sp = speaker.trim().to_ascii_uppercase();
        format!("{sp}: ({}", paren.trim())
    } else {
        format!("{}:", trimmed.to_ascii_uppercase())
    }
}

pub fn porter_running_header(doc: &PanelScriptDoc) -> String {
    let title = if doc.title.trim().is_empty() {
        "TITLE".to_string()
    } else {
        doc.title.trim().to_ascii_uppercase()
    };
    let issue = if doc.issue_or_episode.trim().is_empty() {
        match doc.format {
            PanelFormat::Comic => "ISSUE #1".to_string(),
            PanelFormat::Webtoon => "WEBTOON".to_string(),
        }
    } else {
        match doc.format {
            PanelFormat::Comic => format!("#{}", doc.issue_or_episode.trim()),
            PanelFormat::Webtoon => format!("EP. {}", doc.issue_or_episode.trim()),
        }
    };
    let author = if doc.author.trim().is_empty() {
        "WRITER".to_string()
    } else {
        doc.author.trim().to_ascii_uppercase()
    };
    format!("{title} / {issue} / {author}")
}

pub fn panel_title_header_string(doc: &PanelScriptDoc) -> String {
    let title = if doc.title.trim().is_empty() {
        "UNTITLED SCRIPT".to_string()
    } else {
        doc.title.trim().to_ascii_uppercase()
    };
    let issue = doc.issue_or_episode.trim();
    if issue.is_empty() {
        title
    } else {
        match doc.format {
            PanelFormat::Comic => format!("{title} #{issue}"),
            PanelFormat::Webtoon => format!("{title} · EP. {issue}"),
        }
    }
}

fn container_heading_text(doc: &PanelScriptDoc, c: &PanelContainer, c_idx: usize) -> String {
    match doc.format {
        PanelFormat::Comic => {
            let suffix = strip_comic_page_prefix(&c.title).to_ascii_uppercase();
            if suffix.is_empty() {
                format!("PAGE {}", c_idx + 1)
            } else if suffix.starts_with(':') {
                format!("PAGE {}{suffix}", c_idx + 1)
            } else {
                format!("PAGE {} {suffix}", c_idx + 1)
            }
        }
        PanelFormat::Webtoon => {
            if c.title.trim().is_empty() {
                format!("EPISODE {}", c_idx + 1)
            } else {
                c.title.trim().to_ascii_uppercase()
            }
        }
    }
}

struct PreparedLettering {
    cue_line: String,
    text_lines: Vec<String>,
}

struct PreparedPanel {
    panel_label: String,
    visual_lines: Vec<String>,
    lettering: Vec<PreparedLettering>,
    scroll_gap: Option<String>,
}

struct PreparedContainer {
    heading: String,
    hook_lines: Vec<String>,
    panels: Vec<PreparedPanel>,
}

fn prepare_containers(doc: &PanelScriptDoc, content_w: f32) -> Vec<PreparedContainer> {
    let mut groups = Vec::new();
    let mut continuous_panel = 0usize;

    for (c_idx, c) in doc.containers.iter().enumerate() {
        let heading = container_heading_text(doc, c, c_idx);
        let hook_lines = match c.hook.as_deref().map(str::trim) {
            Some(h) if !h.is_empty() => wrap_courier_text(
                &format!("HOOK: {h}"),
                false,
                true,
                10.5,
                content_w,
                content_w,
            ),
            _ => Vec::new(),
        };

        let mut panels = Vec::new();
        for (p_idx, p) in c.panels.iter().enumerate() {
            continuous_panel += 1;
            let p_num = match doc.format {
                PanelFormat::Comic => p_idx + 1,
                PanelFormat::Webtoon => continuous_panel,
            };
            let num_str = match doc.format {
                PanelFormat::Webtoon => format!("{p_num:02}"),
                PanelFormat::Comic => p_num.to_string(),
            };
            let panel_label = format!("Panel {num_str}. ");
            let label_w =
                measure_text_pt(FontFamily::Courier, true, false, PANEL_BODY_SIZE, &panel_label);

            let visual_lines = if p.visual.trim().is_empty() {
                vec![String::new()]
            } else {
                wrap_courier_text(
                    p.visual.trim(),
                    false,
                    false,
                    PANEL_BODY_SIZE,
                    (content_w - label_w).max(80.0),
                    content_w,
                )
            };

            let mut lettering = Vec::new();
            for l in &p.lines {
                let (cue_line, body_text) = match l.kind {
                    PanelLineKind::Dialogue => (
                        format_porter_character_cue(
                            l.character.as_deref().unwrap_or("CHARACTER"),
                        ),
                        l.text.trim().to_string(),
                    ),
                    PanelLineKind::Caption => {
                        ("CAPTION:".to_string(), l.text.trim().to_string())
                    }
                    PanelLineKind::Sfx => (
                        "SFX:".to_string(),
                        l.text.trim().to_ascii_uppercase(),
                    ),
                };
                let text_lines = if body_text.is_empty() {
                    Vec::new()
                } else {
                    wrap_courier_text(
                        &body_text,
                        false,
                        false,
                        PANEL_BODY_SIZE,
                        content_w,
                        content_w,
                    )
                };
                lettering.push(PreparedLettering {
                    cue_line,
                    text_lines,
                });
            }

            let scroll_gap = p
                .scroll_gap_after
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(str::to_string);

            panels.push(PreparedPanel {
                panel_label,
                visual_lines,
                lettering,
                scroll_gap,
            });
        }

        groups.push(PreparedContainer {
            heading,
            hook_lines,
            panels,
        });
    }

    groups
}

pub fn paginate_panel_script(
    doc: &PanelScriptDoc,
    paper: PaperSize,
    page_break_per_comic_page: bool,
) -> PaginatedPanelScript {
    let (page_w, page_h) = paper_dimensions_pt(paper);
    let content_w = page_w - PANEL_MARGIN_L - PANEL_MARGIN_R;
    let max_y = page_h - PANEL_MARGIN_BOTTOM;
    let break_per_container = page_break_per_comic_page && doc.format == PanelFormat::Comic;

    let groups = prepare_containers(doc, content_w);

    let mut pages: Vec<Vec<PanelPageCmd>> = Vec::new();
    let mut cur_cmds: Vec<PanelPageCmd> = Vec::new();
    let mut cur_y = PANEL_MARGIN_TOP;

    let flush_page =
        |pages: &mut Vec<Vec<PanelPageCmd>>, cur_cmds: &mut Vec<PanelPageCmd>, cur_y: &mut f32| {
            pages.push(std::mem::take(cur_cmds));
            *cur_y = PANEL_MARGIN_TOP;
        };

    let display_title = if doc.title.trim().is_empty() {
        match doc.format {
            PanelFormat::Comic => "Untitled Comic Book Script".to_string(),
            PanelFormat::Webtoon => "Untitled Webtoon Script".to_string(),
        }
    } else {
        doc.title.trim().to_string()
    };
    for tl in wrap_courier_text(&display_title, true, false, 15.0, content_w, content_w) {
        cur_cmds.push(PanelPageCmd::ScriptTitle { y: cur_y, text: tl });
        cur_y += 20.0;
    }
    cur_y += 12.0;

    for (g_idx, group) in groups.into_iter().enumerate() {
        if g_idx > 0 && !cur_cmds.is_empty() {
            if break_per_container || cur_y + 84.0 > max_y {
                flush_page(&mut pages, &mut cur_cmds, &mut cur_y);
            } else {
                cur_y += 16.0;
            }
        }

        cur_cmds.push(PanelPageCmd::PageHeading {
            y: cur_y,
            text: group.heading,
        });
        cur_y += 24.0;

        if !group.hook_lines.is_empty() {
            for hl in group.hook_lines {
                if cur_y + PANEL_LINE_H > max_y {
                    flush_page(&mut pages, &mut cur_cmds, &mut cur_y);
                }
                cur_cmds.push(PanelPageCmd::HookLine { y: cur_y, text: hl });
                cur_y += 14.0;
            }
            cur_y += 8.0;
        }

        for p in group.panels {
            let min_needed = (p.visual_lines.len().min(2) as f32) * PANEL_LINE_H;
            if cur_y + min_needed > max_y && !cur_cmds.is_empty() {
                flush_page(&mut pages, &mut cur_cmds, &mut cur_y);
            }

            let mut v_iter = p.visual_lines.into_iter();
            let first_vis = v_iter.next().unwrap_or_default();
            cur_cmds.push(PanelPageCmd::PanelFirstLine {
                y: cur_y,
                label: p.panel_label,
                text: first_vis,
            });
            cur_y += PANEL_LINE_H;

            for vl in v_iter {
                if cur_y + PANEL_LINE_H > max_y {
                    flush_page(&mut pages, &mut cur_cmds, &mut cur_y);
                }
                cur_cmds.push(PanelPageCmd::BodyLine { y: cur_y, text: vl });
                cur_y += PANEL_LINE_H;
            }
            cur_y += 12.0;

            for item in p.lettering {
                let needed = if item.text_lines.is_empty() {
                    PANEL_LINE_H
                } else {
                    PANEL_LINE_H * 2.0
                };
                if cur_y + needed > max_y && !cur_cmds.is_empty() {
                    flush_page(&mut pages, &mut cur_cmds, &mut cur_y);
                }
                cur_cmds.push(PanelPageCmd::BodyLine {
                    y: cur_y,
                    text: item.cue_line,
                });
                cur_y += PANEL_LINE_H;

                for tl in item.text_lines {
                    if cur_y + PANEL_LINE_H > max_y {
                        flush_page(&mut pages, &mut cur_cmds, &mut cur_y);
                    }
                    cur_cmds.push(PanelPageCmd::BodyLine { y: cur_y, text: tl });
                    cur_y += PANEL_LINE_H;
                }
                cur_y += 12.0;
            }

            if let Some(gap) = p.scroll_gap {
                if cur_y + 22.0 > max_y {
                    flush_page(&mut pages, &mut cur_cmds, &mut cur_y);
                }
                cur_cmds.push(PanelPageCmd::ScrollGap {
                    y: cur_y + 4.0,
                    label: gap,
                });
                cur_y += 22.0;
            }
        }
    }

    if !cur_cmds.is_empty() || pages.is_empty() {
        pages.push(cur_cmds);
    }

    PaginatedPanelScript {
        page_w,
        page_h,
        running_header: porter_running_header(doc),
        pages,
    }
}
