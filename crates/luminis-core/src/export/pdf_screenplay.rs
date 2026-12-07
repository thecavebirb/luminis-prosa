use krilla::geom::{PathBuilder, Point};
use krilla::page::PageSettings;
use krilla::paint::Stroke;
use krilla::surface::Surface;
use krilla::text::TextDirection;
use krilla::Document;

use crate::export::fonts::{draw_watermark, measure_text_pt, FontFamily, FontSet};
use crate::model::{PaperSize, ScreenplayDoc, TitlePageEntry};
use crate::pagination::{
    paginate_screenplay_with_options, PageRow, PaginatedScreenplay, ScreenplayElementKind,
    ScreenplayLine, StyledSpan,
};

#[derive(Debug, Clone)]
pub struct ScreenplayPdfOptions {
    pub paper: PaperSize,
    pub show_scene_numbers: bool,
    pub auto_contd: bool,
    pub show_more_contd: bool,
    pub include_title_page: bool,
    pub watermark: Option<String>,
}

impl Default for ScreenplayPdfOptions {
    fn default() -> Self {
        Self {
            paper: PaperSize::UsLetter,
            show_scene_numbers: true,
            auto_contd: true,
            show_more_contd: true,
            include_title_page: true,
            watermark: None,
        }
    }
}

pub fn export_screenplay_pdf(
    doc: &ScreenplayDoc,
    paper: PaperSize,
    show_scene_numbers: bool,
    auto_contd: bool,
) -> Result<Vec<u8>, String> {
    export_screenplay_pdf_with_options(
        doc,
        &ScreenplayPdfOptions {
            paper,
            show_scene_numbers,
            auto_contd,
            ..Default::default()
        },
    )
}

pub fn export_screenplay_pdf_with_options(
    doc: &ScreenplayDoc,
    opts: &ScreenplayPdfOptions,
) -> Result<Vec<u8>, String> {
    let fonts = FontSet::load()?;
    let paginated = paginate_screenplay_with_options(
        doc,
        opts.paper,
        opts.auto_contd,
        opts.show_more_contd,
    );

    let (page_w, page_h) = match opts.paper {
        PaperSize::UsLetter => (612.0_f32, 792.0_f32),
        PaperSize::A4 => (595.28_f32, 841.89_f32),
    };

    let mut pdf = Document::new();

    if opts.include_title_page && !doc.title_page.is_empty() {
        render_title_page(
            &mut pdf,
            &fonts,
            &doc.title_page,
            page_w,
            page_h,
            opts.watermark.as_deref(),
        )?;
    }

    render_script_pages(
        &mut pdf,
        &fonts,
        &paginated,
        page_w,
        page_h,
        opts.show_scene_numbers,
        opts.watermark.as_deref(),
    );

    pdf.finish()
        .map_err(|e| format!("Failed to finalize screenplay PDF: {e:?}"))
}

fn render_title_page(
    pdf: &mut Document,
    fonts: &FontSet,
    entries: &[TitlePageEntry],
    page_w: f32,
    page_h: f32,
    watermark: Option<&str>,
) -> Result<(), String> {
    let settings =
        PageSettings::from_wh(page_w, page_h).ok_or_else(|| "Invalid page size".to_string())?;
    let mut page = pdf.start_page_with(settings);
    let mut surface = page.surface();

    let find_val = |keys: &[&str]| -> Vec<String> {
        for e in entries {
            let k = e.key.trim().to_ascii_lowercase();
            if keys.iter().any(|target| *target == k) {
                return e.values.clone();
            }
        }
        Vec::new()
    };

    let title_lines = find_val(&["title"]);
    let credit_lines = find_val(&["credit"]);
    let author_lines = find_val(&["author", "authors"]);
    let source_lines = find_val(&["source"]);
    let contact_lines = find_val(&["contact"]);
    let draft_lines = find_val(&["draft date", "date"]);
    let copyright_lines = find_val(&["copyright"]);

    let font_size = 12.0_f32;
    let line_h = 14.4_f32;
    let mut y = page_h * 0.36;

    for t in &title_lines {
        let up = t.to_ascii_uppercase();
        let w = measure_text_pt(FontFamily::Courier, true, false, font_size, &up);
        let x = ((page_w - w) * 0.5).max(72.0);
        surface.draw_text(
            Point::from_xy(x, y),
            fonts.courier_bold.clone(),
            font_size,
            &up,
            false,
            TextDirection::LeftToRight,
        );
        y += line_h;
    }

    if !credit_lines.is_empty() {
        y += line_h * 1.5;
        for c in &credit_lines {
            let w = measure_text_pt(FontFamily::Courier, false, false, font_size, c);
            let x = ((page_w - w) * 0.5).max(72.0);
            surface.draw_text(
                Point::from_xy(x, y),
                fonts.courier_regular.clone(),
                font_size,
                c,
                false,
                TextDirection::LeftToRight,
            );
            y += line_h;
        }
    }

    if !author_lines.is_empty() {
        y += line_h * 0.6;
        for a in &author_lines {
            let w = measure_text_pt(FontFamily::Courier, false, false, font_size, a);
            let x = ((page_w - w) * 0.5).max(72.0);
            surface.draw_text(
                Point::from_xy(x, y),
                fonts.courier_regular.clone(),
                font_size,
                a,
                false,
                TextDirection::LeftToRight,
            );
            y += line_h;
        }
    }

    if !source_lines.is_empty() {
        y += line_h * 1.4;
        for s in &source_lines {
            let w = measure_text_pt(FontFamily::Courier, false, false, font_size, s);
            let x = ((page_w - w) * 0.5).max(72.0);
            surface.draw_text(
                Point::from_xy(x, y),
                fonts.courier_regular.clone(),
                font_size,
                s,
                false,
                TextDirection::LeftToRight,
            );
            y += line_h;
        }
    }

    // Bottom left: Contact
    let mut bottom_left_y = page_h - 72.0 - (contact_lines.len().max(1) as f32 * line_h);
    for line in &contact_lines {
        surface.draw_text(
            Point::from_xy(108.0, bottom_left_y),
            fonts.courier_regular.clone(),
            font_size,
            line,
            false,
            TextDirection::LeftToRight,
        );
        bottom_left_y += line_h;
    }

    // Bottom right: Draft date + copyright
    let mut right_items = draft_lines;
    right_items.extend(copyright_lines);
    let mut bottom_right_y = page_h - 72.0 - (right_items.len().max(1) as f32 * line_h);
    for line in &right_items {
        let w = measure_text_pt(FontFamily::Courier, false, false, font_size, line);
        let x = (page_w - 72.0 - w).max(320.0);
        surface.draw_text(
            Point::from_xy(x, bottom_right_y),
            fonts.courier_regular.clone(),
            font_size,
            line,
            false,
            TextDirection::LeftToRight,
        );
        bottom_right_y += line_h;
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

fn render_script_pages(
    pdf: &mut Document,
    fonts: &FontSet,
    paginated: &PaginatedScreenplay,
    page_w: f32,
    page_h: f32,
    show_scene_numbers: bool,
    watermark: Option<&str>,
) {
    let font_size = 12.0_f32;
    let line_h = 12.0_f32;
    let top_margin = 72.0_f32;

    for sp_page in &paginated.pages {
        let Some(settings) = PageSettings::from_wh(page_w, page_h) else {
            continue;
        };
        let mut page = pdf.start_page_with(settings);
        let mut surface = page.surface();

        // Standard screenplay page numbering starts at page 2 top-right
        if sp_page.page_number >= 2 {
            let num_label = format!("{}.", sp_page.page_number);
            let w = measure_text_pt(FontFamily::Courier, false, false, font_size, &num_label);
            surface.draw_text(
                Point::from_xy(page_w - 72.0 - w, 46.0),
                fonts.courier_regular.clone(),
                font_size,
                &num_label,
                false,
                TextDirection::LeftToRight,
            );
        }

        let mut y = top_margin + 10.0;
        let mut skip_blank_slots = 0usize;

        for row in &sp_page.rows {
            match row {
                PageRow::Blank => {
                    if skip_blank_slots > 0 {
                        skip_blank_slots -= 1;
                        continue;
                    }
                    y += line_h;
                }
                PageRow::Single { line } => {
                    draw_single_line(
                        &mut surface,
                        fonts,
                        line,
                        y,
                        page_w,
                        font_size,
                        show_scene_numbers,
                    );
                    y += line_h;
                }
                PageRow::Dual { dual } => {
                    let max_h = dual.left.len().max(dual.right.len());
                    for row_i in 0..max_h {
                        if let Some(left_line) = dual.left.get(row_i) {
                            let x = match left_line.kind {
                                ScreenplayElementKind::Character => 156.0,
                                ScreenplayElementKind::Parenthetical => 134.0,
                                _ => 108.0,
                            };
                            draw_spans(&mut surface, fonts, &left_line.spans, x, y, font_size);
                        }
                        if let Some(right_line) = dual.right.get(row_i) {
                            let x = match right_line.kind {
                                ScreenplayElementKind::Character => 380.0,
                                ScreenplayElementKind::Parenthetical => 358.0,
                                _ => 332.0,
                            };
                            draw_spans(&mut surface, fonts, &right_line.spans, x, y, font_size);
                        }
                        y += line_h;
                    }
                    skip_blank_slots = max_h.saturating_sub(1);
                }
            }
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
    }
}

fn draw_single_line(
    surface: &mut Surface,
    fonts: &FontSet,
    line: &ScreenplayLine,
    y: f32,
    page_w: f32,
    font_size: f32,
    show_scene_numbers: bool,
) {
    let total_w = spans_width_pt(&line.spans, font_size);
    let x = match line.kind {
        ScreenplayElementKind::SceneHeading | ScreenplayElementKind::Action => 108.0,
        ScreenplayElementKind::Character | ScreenplayElementKind::ContdCharacter => 266.0,
        ScreenplayElementKind::Parenthetical => 223.0,
        ScreenplayElementKind::Dialogue | ScreenplayElementKind::Lyric => 180.0,
        ScreenplayElementKind::More => 295.0,
        ScreenplayElementKind::Transition => (page_w - 72.0 - total_w).max(360.0),
        ScreenplayElementKind::Centered => ((page_w - total_w) * 0.5).max(108.0),
    };

    if show_scene_numbers && line.kind == ScreenplayElementKind::SceneHeading {
        if let Some(num) = &line.scene_number {
            surface.draw_text(
                Point::from_xy(64.0, y),
                fonts.courier_bold.clone(),
                font_size,
                num,
                false,
                TextDirection::LeftToRight,
            );
            let rw = measure_text_pt(FontFamily::Courier, true, false, font_size, num);
            surface.draw_text(
                Point::from_xy((page_w - 44.0 - rw).max(520.0), y),
                fonts.courier_bold.clone(),
                font_size,
                num,
                false,
                TextDirection::LeftToRight,
            );
        }
    }

    draw_spans(surface, fonts, &line.spans, x, y, font_size);
}

fn draw_spans(
    surface: &mut Surface,
    fonts: &FontSet,
    spans: &[StyledSpan],
    start_x: f32,
    y: f32,
    font_size: f32,
) {
    let mut x = start_x;
    for sp in spans {
        if sp.text.is_empty() {
            continue;
        }
        let font = fonts.pick(FontFamily::Courier, sp.bold, sp.italic);
        surface.draw_text(
            Point::from_xy(x, y),
            font,
            font_size,
            &sp.text,
            false,
            TextDirection::LeftToRight,
        );
        let w = measure_text_pt(FontFamily::Courier, sp.bold, sp.italic, font_size, &sp.text);
        if sp.underline {
            draw_hline(surface, x, y + 1.8, x + w);
        }
        if sp.strike {
            draw_hline(surface, x, y - 3.6, x + w);
        }
        x += w;
    }
}

fn draw_hline(surface: &mut Surface, x1: f32, y: f32, x2: f32) {
    let mut pb = PathBuilder::new();
    pb.move_to(x1, y);
    pb.line_to(x2, y);
    if let Some(path) = pb.finish() {
        surface.set_stroke(Some(Stroke {
            width: 0.65,
            ..Default::default()
        }));
        surface.draw_path(&path);
        surface.set_stroke(None);
    }
}

fn spans_width_pt(spans: &[StyledSpan], font_size: f32) -> f32 {
    spans
        .iter()
        .map(|s| measure_text_pt(FontFamily::Courier, s.bold, s.italic, font_size, &s.text))
        .sum()
}
