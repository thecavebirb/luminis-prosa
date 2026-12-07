use krilla::color::rgb;
use krilla::geom::{PathBuilder, Point};
use krilla::num::NormalizedF32;
use krilla::page::PageSettings;
use krilla::paint::{Fill, Stroke};
use krilla::surface::Surface;
use krilla::text::TextDirection;
use krilla::Document;

use crate::export::fonts::{draw_watermark, measure_text_pt, FontFamily, FontSet};
use crate::model::{
    PanelContainer, PanelFormat, PanelLineKind, PanelScriptDoc, PaperSize,
};

#[derive(Debug, Clone)]
pub struct PanelPdfOptions {
    pub paper: PaperSize,
    pub include_title_page: bool,
    pub page_break_per_comic_page: bool,
    pub watermark: Option<String>,
}

impl Default for PanelPdfOptions {
    fn default() -> Self {
        Self {
            paper: PaperSize::UsLetter,
            include_title_page: true,
            page_break_per_comic_page: true,
            watermark: None,
        }
    }
}

pub fn export_panel_pdf(doc: &PanelScriptDoc, paper: PaperSize) -> Result<Vec<u8>, String> {
    export_panel_pdf_with_options(
        doc,
        &PanelPdfOptions {
            paper,
            page_break_per_comic_page: doc.format == PanelFormat::Comic,
            ..Default::default()
        },
    )
}

pub fn export_panel_pdf_with_options(
    doc: &PanelScriptDoc,
    opts: &PanelPdfOptions,
) -> Result<Vec<u8>, String> {
    let fonts = FontSet::load()?;
    let (page_w, page_h) = match opts.paper {
        PaperSize::UsLetter => (612.0_f32, 792.0_f32),
        PaperSize::A4 => (595.28_f32, 841.89_f32),
    };

    let mut pdf = Document::new();

    if opts.include_title_page {
        render_title_page(&mut pdf, &fonts, doc, page_w, page_h, opts.watermark.as_deref())?;
    }

    render_panel_pages(&mut pdf, &fonts, doc, opts, page_w, page_h)?;

    pdf.finish()
        .map_err(|e| format!("Failed to finalize panel script PDF: {e:?}"))
}

fn draw_hline(surface: &mut Surface, x1: f32, y: f32, x2: f32, width: f32, color: rgb::Color) {
    let mut pb = PathBuilder::new();
    pb.move_to(x1, y);
    pb.line_to(x2, y);
    if let Some(path) = pb.finish() {
        surface.set_stroke(Some(Stroke {
            paint: color.into(),
            width,
            ..Default::default()
        }));
        surface.draw_path(&path);
        surface.set_stroke(None);
    }
}

fn draw_colored_text(
    surface: &mut Surface,
    font: krilla::text::Font,
    size: f32,
    x: f32,
    y: f32,
    text: &str,
    color: rgb::Color,
) {
    if text.is_empty() {
        return;
    }
    surface.set_fill(Some(Fill {
        paint: color.into(),
        opacity: NormalizedF32::ONE,
        rule: Default::default(),
    }));
    surface.draw_text(
        Point::from_xy(x, y),
        font,
        size,
        text,
        false,
        TextDirection::LeftToRight,
    );
    surface.set_fill(None);
}

fn wrap_courier_text(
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

fn format_porter_character_cue(raw: &str) -> String {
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

fn porter_running_header(doc: &PanelScriptDoc) -> String {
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

fn title_header_string(doc: &PanelScriptDoc) -> String {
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

fn render_title_page(
    pdf: &mut Document,
    fonts: &FontSet,
    doc: &PanelScriptDoc,
    page_w: f32,
    page_h: f32,
    watermark: Option<&str>,
) -> Result<(), String> {
    let settings =
        PageSettings::from_wh(page_w, page_h).ok_or_else(|| "Invalid page size".to_string())?;
    let mut page = pdf.start_page_with(settings);
    let mut surface = page.surface();

    let ink = rgb::Color::new(22, 22, 24);
    let muted = rgb::Color::new(98, 98, 104);
    let rule = rgb::Color::new(190, 188, 182);

    let full_title = title_header_string(doc);
    let title_lines =
        wrap_courier_text(&full_title, true, false, 18.0, page_w - 144.0, page_w - 144.0);
    let mut y = page_h * 0.34;
    for tl in &title_lines {
        let w = measure_text_pt(FontFamily::Courier, true, false, 18.0, tl);
        draw_colored_text(
            &mut surface,
            fonts.courier_bold.clone(),
            18.0,
            ((page_w - w) * 0.5).max(72.0),
            y,
            tl,
            ink,
        );
        y += 24.0;
    }

    let format_sub = match doc.format {
        PanelFormat::Comic => "PRINT COMIC · FULL SCRIPT",
        PanelFormat::Webtoon => "WEBTOON · VERTICAL SCROLL SCRIPT",
    };
    let sub_w = measure_text_pt(FontFamily::Courier, false, true, 11.0, format_sub);
    y += 4.0;
    draw_colored_text(
        &mut surface,
        fonts.courier_italic.clone(),
        11.0,
        (page_w - sub_w) * 0.5,
        y,
        format_sub,
        muted,
    );

    y += 18.0;
    draw_hline(
        &mut surface,
        page_w * 0.5 - 70.0,
        y,
        page_w * 0.5 + 70.0,
        0.8,
        rule,
    );

    if !doc.author.trim().is_empty() {
        y += 28.0;
        let by = "Written by";
        let by_w = measure_text_pt(FontFamily::Courier, false, false, 11.0, by);
        draw_colored_text(
            &mut surface,
            fonts.courier_regular.clone(),
            11.0,
            (page_w - by_w) * 0.5,
            y,
            by,
            muted,
        );
        y += 18.0;
        let author = doc.author.trim();
        let aw = measure_text_pt(FontFamily::Courier, true, false, 12.5, author);
        draw_colored_text(
            &mut surface,
            fonts.courier_bold.clone(),
            12.5,
            ((page_w - aw) * 0.5).max(72.0),
            y,
            author,
            ink,
        );
    }

    let container_count = doc.containers.len();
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

    let unit_label = match doc.format {
        PanelFormat::Comic => "Comic Pages",
        PanelFormat::Webtoon => "Episodes",
    };
    let stats = [
        format!("{unit_label}: {container_count}"),
        format!("Total Panels: {panel_count}"),
        format!("Balloons / Captions: {balloon_count}  ·  SFX: {sfx_count}"),
        format!("Script Words: {word_count}"),
    ];
    let mut sy = page_h - 72.0 - (stats.len() as f32 * 14.0);
    for line in &stats {
        draw_colored_text(
            &mut surface,
            fonts.courier_regular.clone(),
            10.0,
            72.0,
            sy,
            line,
            muted,
        );
        sy += 14.0;
    }

    draw_watermark(
        &mut surface,
        fonts.courier_bold.clone(),
        FontFamily::Courier,
        watermark,
        page_w,
        page_h,
    );

    surface.finish();
    page.finish();
    Ok(())
}

fn container_heading_text(doc: &PanelScriptDoc, c: &PanelContainer, c_idx: usize) -> String {
    match doc.format {
        PanelFormat::Comic => {
            let trimmed = c.title.trim();
            if trimmed.is_empty() {
                format!("PAGE {}", c_idx + 1)
            } else {
                // Keep clean "PAGE N" (strip parenthetical panel counts if present)
                let upper = trimmed.to_ascii_uppercase();
                if upper.starts_with("PAGE ") {
                    if let Some(paren) = upper.find('(') {
                        upper[..paren].trim().to_string()
                    } else {
                        upper
                    }
                } else {
                    format!("PAGE {} {}", c_idx + 1, upper)
                }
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

fn render_panel_pages(
    pdf: &mut Document,
    fonts: &FontSet,
    doc: &PanelScriptDoc,
    opts: &PanelPdfOptions,
    page_w: f32,
    page_h: f32,
) -> Result<(), String> {
    let margin_l = 68.0_f32;
    let margin_r = 68.0_f32;
    let margin_top = 72.0_f32;
    let margin_bottom = 62.0_f32;
    let content_w = page_w - margin_l - margin_r;
    let max_y = page_h - margin_bottom;

    let body_size = 11.0_f32;
    let line_h = 15.0_f32;

    let ink = rgb::Color::new(20, 20, 22);
    let muted = rgb::Color::new(105, 105, 110);
    let rule_light = rgb::Color::new(205, 204, 198);

    let running_hdr = porter_running_header(doc);
    let break_per_container =
        opts.page_break_per_comic_page && doc.format == PanelFormat::Comic;

    let mut groups: Vec<PreparedContainer> = Vec::new();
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
                measure_text_pt(FontFamily::Courier, true, false, body_size, &panel_label);

            let visual_lines = if p.visual.trim().is_empty() {
                vec![String::new()]
            } else {
                wrap_courier_text(
                    p.visual.trim(),
                    false,
                    false,
                    body_size,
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
                    wrap_courier_text(&body_text, false, false, body_size, content_w, content_w)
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

    enum PageCmd {
        ScriptTitle {
            y: f32,
            text: String,
        },
        PageHeading {
            y: f32,
            text: String,
        },
        HookLine {
            y: f32,
            text: String,
        },
        PanelFirstLine {
            y: f32,
            label: String,
            text: String,
        },
        BodyLine {
            y: f32,
            text: String,
        },
        ScrollGap {
            y: f32,
            label: String,
        },
    }

    let mut pages_cmds: Vec<Vec<PageCmd>> = Vec::new();
    let mut cur_cmds: Vec<PageCmd> = Vec::new();
    let mut cur_y = margin_top;

    let flush_page = |pages_cmds: &mut Vec<Vec<PageCmd>>,
                      cur_cmds: &mut Vec<PageCmd>,
                      cur_y: &mut f32| {
        pages_cmds.push(std::mem::take(cur_cmds));
        *cur_y = margin_top;
    };

    // Kenny Porter top-of-page-1 bold script title line
    let display_title = if doc.title.trim().is_empty() {
        match doc.format {
            PanelFormat::Comic => "Untitled Comic Book Script".to_string(),
            PanelFormat::Webtoon => "Untitled Webtoon Script".to_string(),
        }
    } else {
        doc.title.trim().to_string()
    };
    for tl in wrap_courier_text(&display_title, true, false, 15.0, content_w, content_w) {
        cur_cmds.push(PageCmd::ScriptTitle { y: cur_y, text: tl });
        cur_y += 20.0;
    }
    cur_y += 12.0;

    for (g_idx, group) in groups.into_iter().enumerate() {
        if g_idx > 0 && !cur_cmds.is_empty() {
            if break_per_container || cur_y + 84.0 > max_y {
                flush_page(&mut pages_cmds, &mut cur_cmds, &mut cur_y);
            } else {
                cur_y += 16.0;
            }
        }

        cur_cmds.push(PageCmd::PageHeading {
            y: cur_y,
            text: group.heading,
        });
        cur_y += 24.0;

        if !group.hook_lines.is_empty() {
            for hl in group.hook_lines {
                if cur_y + line_h > max_y {
                    flush_page(&mut pages_cmds, &mut cur_cmds, &mut cur_y);
                }
                cur_cmds.push(PageCmd::HookLine { y: cur_y, text: hl });
                cur_y += 14.0;
            }
            cur_y += 8.0;
        }

        for p in group.panels {
            // Orphan guard: keep Panel N. with at least 2 lines
            let min_needed = (p.visual_lines.len().min(2) as f32) * line_h;
            if cur_y + min_needed > max_y && !cur_cmds.is_empty() {
                flush_page(&mut pages_cmds, &mut cur_cmds, &mut cur_y);
            }

            let mut v_iter = p.visual_lines.into_iter();
            let first_vis = v_iter.next().unwrap_or_default();
            cur_cmds.push(PageCmd::PanelFirstLine {
                y: cur_y,
                label: p.panel_label,
                text: first_vis,
            });
            cur_y += line_h;

            for vl in v_iter {
                if cur_y + line_h > max_y {
                    flush_page(&mut pages_cmds, &mut cur_cmds, &mut cur_y);
                }
                cur_cmds.push(PageCmd::BodyLine { y: cur_y, text: vl });
                cur_y += line_h;
            }

            // Blank line after panel description
            cur_y += 12.0;

            for item in p.lettering {
                // Keep cue line with at least its first text line
                let needed = if item.text_lines.is_empty() {
                    line_h
                } else {
                    line_h * 2.0
                };
                if cur_y + needed > max_y && !cur_cmds.is_empty() {
                    flush_page(&mut pages_cmds, &mut cur_cmds, &mut cur_y);
                }
                cur_cmds.push(PageCmd::BodyLine {
                    y: cur_y,
                    text: item.cue_line,
                });
                cur_y += line_h;

                for tl in item.text_lines {
                    if cur_y + line_h > max_y {
                        flush_page(&mut pages_cmds, &mut cur_cmds, &mut cur_y);
                    }
                    cur_cmds.push(PageCmd::BodyLine { y: cur_y, text: tl });
                    cur_y += line_h;
                }
                // Blank line between lettering blocks
                cur_y += 12.0;
            }

            if let Some(gap) = p.scroll_gap {
                if cur_y + 22.0 > max_y {
                    flush_page(&mut pages_cmds, &mut cur_cmds, &mut cur_y);
                }
                cur_cmds.push(PageCmd::ScrollGap {
                    y: cur_y + 4.0,
                    label: gap,
                });
                cur_y += 22.0;
            }
        }
    }

    if !cur_cmds.is_empty() || pages_cmds.is_empty() {
        pages_cmds.push(cur_cmds);
    }

    let settings =
        PageSettings::from_wh(page_w, page_h).ok_or_else(|| "Invalid page size".to_string())?;

    for (idx, cmds) in pages_cmds.into_iter().enumerate() {
        let page_num = idx + 1;
        let mut page = pdf.start_page_with(settings.clone());
        let mut surface = page.surface();

        // Porter muted top running header: "TITLE / #1 / WRITER          1"
        draw_colored_text(
            &mut surface,
            fonts.courier_regular.clone(),
            9.5,
            margin_l,
            38.0,
            &running_hdr,
            muted,
        );
        let p_str = page_num.to_string();
        let pw = measure_text_pt(FontFamily::Courier, false, false, 9.5, &p_str);
        draw_colored_text(
            &mut surface,
            fonts.courier_regular.clone(),
            9.5,
            page_w - margin_r - pw,
            38.0,
            &p_str,
            muted,
        );

        for cmd in cmds {
            match cmd {
                PageCmd::ScriptTitle { y, text } => {
                    draw_colored_text(
                        &mut surface,
                        fonts.courier_bold.clone(),
                        15.0,
                        margin_l,
                        y,
                        &text,
                        ink,
                    );
                }
                PageCmd::PageHeading { y, text } => {
                    draw_colored_text(
                        &mut surface,
                        fonts.courier_bold.clone(),
                        13.5,
                        margin_l,
                        y,
                        &text,
                        ink,
                    );
                    let w = measure_text_pt(FontFamily::Courier, true, false, 13.5, &text);
                    draw_hline(&mut surface, margin_l, y + 2.2, margin_l + w, 1.0, ink);
                }
                PageCmd::HookLine { y, text } => {
                    draw_colored_text(
                        &mut surface,
                        fonts.courier_italic.clone(),
                        10.5,
                        margin_l,
                        y,
                        &text,
                        muted,
                    );
                }
                PageCmd::PanelFirstLine { y, label, text } => {
                    draw_colored_text(
                        &mut surface,
                        fonts.courier_bold.clone(),
                        body_size,
                        margin_l,
                        y,
                        &label,
                        ink,
                    );
                    let lw = measure_text_pt(FontFamily::Courier, true, false, body_size, &label);
                    draw_colored_text(
                        &mut surface,
                        fonts.courier_regular.clone(),
                        body_size,
                        margin_l + lw,
                        y,
                        &text,
                        ink,
                    );
                }
                PageCmd::BodyLine { y, text } => {
                    draw_colored_text(
                        &mut surface,
                        fonts.courier_regular.clone(),
                        body_size,
                        margin_l,
                        y,
                        &text,
                        ink,
                    );
                }
                PageCmd::ScrollGap { y, label } => {
                    let badge = format!("[ {} ]", label.to_ascii_uppercase());
                    let bw = measure_text_pt(FontFamily::Courier, true, false, 9.5, &badge);
                    let cx = margin_l + (content_w - bw) * 0.5;
                    draw_hline(
                        &mut surface,
                        margin_l + 24.0,
                        y - 3.0,
                        cx - 8.0,
                        0.5,
                        rule_light,
                    );
                    draw_colored_text(
                        &mut surface,
                        fonts.courier_bold.clone(),
                        9.5,
                        cx,
                        y,
                        &badge,
                        muted,
                    );
                    draw_hline(
                        &mut surface,
                        cx + bw + 8.0,
                        y - 3.0,
                        page_w - margin_r - 24.0,
                        0.5,
                        rule_light,
                    );
                }
            }
        }

        draw_watermark(
            &mut surface,
            fonts.courier_bold.clone(),
            FontFamily::Courier,
            opts.watermark.as_deref(),
            page_w,
            page_h,
        );

        surface.finish();
        page.finish();
    }

    Ok(())
}
