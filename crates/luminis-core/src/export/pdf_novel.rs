use krilla::color::rgb;
use krilla::geom::{PathBuilder, Point, Rect, Size};
use krilla::image::Image;
use krilla::num::NormalizedF32;
use krilla::page::PageSettings;
use krilla::paint::{Fill, Stroke};
use krilla::surface::Surface;
use krilla::text::TextDirection;
use krilla::Document;

use crate::export::fonts::{
    draw_watermark, load_cover_image, measure_text_pt, parse_hex_color, CoverImageKind,
    FontFamily, FontSet,
};
use crate::model::{count_words_in_runs, NovelBlock, NovelDoc, NovelLayout};
use crate::pagination::{paginate_novel, NovelLineKind, StyledSpan};

#[derive(Debug, Clone)]
pub struct NovelPdfOptions {
    pub layout: NovelLayout,
    pub include_cover_page: bool,
    pub watermark: Option<String>,
}

impl Default for NovelPdfOptions {
    fn default() -> Self {
        Self {
            layout: NovelLayout::Book,
            include_cover_page: true,
            watermark: None,
        }
    }
}

pub fn export_novel_pdf(doc: &NovelDoc, layout: NovelLayout) -> Result<Vec<u8>, String> {
    export_novel_pdf_with_options(
        doc,
        &NovelPdfOptions {
            layout,
            ..Default::default()
        },
    )
}

pub fn export_novel_pdf_with_options(
    doc: &NovelDoc,
    opts: &NovelPdfOptions,
) -> Result<Vec<u8>, String> {
    let fonts = FontSet::load()?;
    let effective_layout = match opts.layout {
        NovelLayout::Flow | NovelLayout::WebNovel => NovelLayout::Book,
        NovelLayout::ShortStory => NovelLayout::Shunn,
        other => other,
    };
    let paginated = paginate_novel(doc, effective_layout);

    let mut pdf = Document::new();
    let family = match effective_layout {
        NovelLayout::Shunn => FontFamily::Courier,
        _ => FontFamily::Serif,
    };

    if opts.include_cover_page {
        render_novel_cover(
            &mut pdf,
            &fonts,
            doc,
            effective_layout,
            paginated.page_width_pt,
            paginated.page_height_pt,
            opts.watermark.as_deref(),
        )?;
    }

    let surname = if doc.metadata.surname.trim().is_empty() {
        doc.metadata
            .author
            .split_whitespace()
            .last()
            .unwrap_or("AUTHOR")
            .to_ascii_uppercase()
    } else {
        doc.metadata.surname.trim().to_ascii_uppercase()
    };
    let short_title = doc.metadata.title.trim().to_ascii_uppercase();

    for np in &paginated.pages {
        let Some(settings) =
            PageSettings::from_wh(paginated.page_width_pt, paginated.page_height_pt)
        else {
            continue;
        };
        let mut page = pdf.start_page_with(settings);
        let mut surface = page.surface();

        match effective_layout {
            NovelLayout::Shunn => {
                let header = if short_title.is_empty() {
                    format!("{} / {}", surname, np.page_number)
                } else {
                    format!("{} / {} / {}", surname, short_title, np.page_number)
                };
                let w = measure_text_pt(FontFamily::Courier, false, false, 12.0, &header);
                surface.draw_text(
                    Point::from_xy(
                        (paginated.page_width_pt - paginated.margin_right_pt - w).max(72.0),
                        46.0,
                    ),
                    fonts.courier_regular.clone(),
                    12.0,
                    &header,
                    false,
                    TextDirection::LeftToRight,
                );
            }
            _ => {
                let num_str = np.page_number.to_string();
                let nw = measure_text_pt(FontFamily::Serif, false, false, 9.5, &num_str);
                surface.draw_text(
                    Point::from_xy(
                        (paginated.page_width_pt - nw) * 0.5,
                        paginated.page_height_pt - 30.0,
                    ),
                    fonts.serif_regular.clone(),
                    9.5,
                    &num_str,
                    false,
                    TextDirection::LeftToRight,
                );
                if np.page_number > 1 && !doc.metadata.title.trim().is_empty() {
                    let tw = measure_text_pt(
                        FontFamily::Serif,
                        false,
                        true,
                        9.0,
                        doc.metadata.title.trim(),
                    );
                    surface.draw_text(
                        Point::from_xy((paginated.page_width_pt - tw) * 0.5, 34.0),
                        fonts.serif_italic.clone(),
                        9.0,
                        doc.metadata.title.trim(),
                        false,
                        TextDirection::LeftToRight,
                    );
                }
            }
        }

        let content_w =
            paginated.page_width_pt - paginated.margin_left_pt - paginated.margin_right_pt;

        for line in &np.lines {
            let font_size = match (effective_layout, line.kind) {
                (NovelLayout::Book, NovelLineKind::ChapterTitle) => 18.0,
                _ => paginated.font_size_pt,
            };
            let line_w: f32 = line
                .spans
                .iter()
                .map(|s| measure_text_pt(family, s.bold, s.italic, font_size, &s.text))
                .sum();

            let x = match line.kind {
                NovelLineKind::ChapterTitle | NovelLineKind::SceneBreak => {
                    paginated.margin_left_pt + ((content_w - line_w) * 0.5).max(0.0)
                }
                _ => paginated.margin_left_pt + line.first_line_indent_pt,
            };
            let y = paginated.margin_top_pt + line.y_offset_pt + font_size;

            if let Some(dc) = &line.drop_cap {
                surface.draw_text(
                    Point::from_xy(
                        paginated.margin_left_pt,
                        paginated.margin_top_pt + line.y_offset_pt + 24.0,
                    ),
                    fonts.serif_regular.clone(),
                    dc.font_size_pt,
                    &dc.letter,
                    false,
                    TextDirection::LeftToRight,
                );
            }

            draw_novel_spans(&mut surface, &fonts, family, &line.spans, x, y, font_size);
        }

        draw_watermark(
            &mut surface,
            fonts.pick(family, true, false),
            family,
            opts.watermark.as_deref(),
            paginated.page_width_pt,
            paginated.page_height_pt,
        );

        surface.finish();
        page.finish();
    }

    pdf.finish()
        .map_err(|e| format!("Failed to finalize novel PDF: {e:?}"))
}

fn fill_rect(surface: &mut Surface, rect: Rect, color: rgb::Color, opacity: f32) {
    let mut pb = PathBuilder::new();
    pb.push_rect(rect);
    if let Some(path) = pb.finish() {
        surface.set_fill(Some(Fill {
            paint: color.into(),
            opacity: NormalizedF32::new(opacity).unwrap_or(NormalizedF32::ONE),
            rule: Default::default(),
        }));
        surface.draw_path(&path);
        surface.set_fill(None);
    }
}

fn stroke_rect(surface: &mut Surface, rect: Rect, color: rgb::Color, width: f32) {
    let mut pb = PathBuilder::new();
    pb.push_rect(rect);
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

fn decode_krilla_image(spec: &str) -> Option<Image> {
    let (bytes, kind) = load_cover_image(spec)?;
    let data = bytes.into();
    match kind {
        CoverImageKind::Png => Image::from_png(data, true).ok(),
        CoverImageKind::Jpeg => Image::from_jpeg(data, true).ok(),
        CoverImageKind::Webp => Image::from_webp(data, true).ok(),
    }
}

fn render_novel_cover(
    pdf: &mut Document,
    fonts: &FontSet,
    doc: &NovelDoc,
    layout: NovelLayout,
    page_w: f32,
    page_h: f32,
    watermark: Option<&str>,
) -> Result<(), String> {
    let settings =
        PageSettings::from_wh(page_w, page_h).ok_or_else(|| "Invalid page size".to_string())?;
    let mut page = pdf.start_page_with(settings);
    let mut surface = page.surface();

    let title = if doc.metadata.title.trim().is_empty() {
        "Untitled Manuscript"
    } else {
        doc.metadata.title.trim()
    };

    match layout {
        NovelLayout::Shunn => {
            if !doc.metadata.author.trim().is_empty() {
                surface.draw_text(
                    Point::from_xy(72.0, 72.0),
                    fonts.courier_regular.clone(),
                    12.0,
                    doc.metadata.author.trim(),
                    false,
                    TextDirection::LeftToRight,
                );
            }
            let total_words: usize = doc
                .blocks
                .iter()
                .map(|b| match b {
                    NovelBlock::Paragraph { runs, .. } | NovelBlock::BlockQuote { runs, .. } => {
                        count_words_in_runs(runs)
                    }
                    _ => 0,
                })
                .sum();
            let rounded_words = ((total_words + 50) / 100) * 100;
            let wc_label = format!("about {} words", rounded_words.max(total_words));
            let wc_w = measure_text_pt(FontFamily::Courier, false, false, 12.0, &wc_label);
            surface.draw_text(
                Point::from_xy((page_w - 72.0 - wc_w).max(360.0), 72.0),
                fonts.courier_regular.clone(),
                12.0,
                &wc_label,
                false,
                TextDirection::LeftToRight,
            );

            let up = title.to_ascii_uppercase();
            let tw = measure_text_pt(FontFamily::Courier, false, false, 12.0, &up);
            surface.draw_text(
                Point::from_xy(((page_w - tw) * 0.5).max(72.0), page_h * 0.42),
                fonts.courier_regular.clone(),
                12.0,
                &up,
                false,
                TextDirection::LeftToRight,
            );
            if !doc.metadata.author.trim().is_empty() {
                let by_line = format!("by {}", doc.metadata.author.trim());
                let bw = measure_text_pt(FontFamily::Courier, false, false, 12.0, &by_line);
                surface.draw_text(
                    Point::from_xy(((page_w - bw) * 0.5).max(72.0), page_h * 0.42 + 24.0),
                    fonts.courier_regular.clone(),
                    12.0,
                    &by_line,
                    false,
                    TextDirection::LeftToRight,
                );
            }
            draw_watermark(
                &mut surface,
                fonts.courier_bold.clone(),
                FontFamily::Courier,
                watermark,
                page_w,
                page_h,
            );
        }
        _ => {
            let style = if doc.metadata.cover_style.trim().is_empty() {
                "typographic"
            } else {
                doc.metadata.cover_style.trim()
            };
            let bg = parse_hex_color(&doc.metadata.cover_bg, rgb::Color::new(250, 247, 240));
            let fg = parse_hex_color(&doc.metadata.cover_text, rgb::Color::new(30, 28, 26));
            let accent = parse_hex_color(&doc.metadata.cover_accent, rgb::Color::new(140, 74, 30));

            if let Some(full) = Rect::from_xywh(0.0, 0.0, page_w, page_h) {
                fill_rect(&mut surface, full, bg, 1.0);
            }

            if let Some(img) = decode_krilla_image(&doc.metadata.cover_image) {
                if style == "full_bleed" {
                    if let Some(sz) = Size::from_wh(page_w, page_h) {
                        surface.draw_image(img, sz);
                    }
                    if let Some(scrim) = Rect::from_xywh(0.0, 0.0, page_w, page_h) {
                        fill_rect(&mut surface, scrim, rgb::Color::new(15, 14, 12), 0.38);
                    }
                } else if let Some(sz) = Size::from_wh(page_w - 144.0, page_h * 0.34) {
                    surface.push_transform(&krilla::geom::Transform::from_translate(
                        72.0,
                        page_h * 0.44,
                    ));
                    surface.draw_image(img, sz);
                    surface.pop();
                }
            }

            if style == "framed" {
                if let Some(outer) = Rect::from_xywh(28.0, 28.0, page_w - 56.0, page_h - 56.0) {
                    stroke_rect(&mut surface, outer, accent, 1.4);
                }
                if let Some(inner) = Rect::from_xywh(34.0, 34.0, page_w - 68.0, page_h - 68.0) {
                    stroke_rect(&mut surface, inner, accent, 0.5);
                }
            } else if style == "band" {
                if let Some(band) = Rect::from_xywh(0.0, page_h * 0.24, page_w, page_h * 0.28) {
                    fill_rect(&mut surface, band, accent, 0.92);
                }
            }

            let title_color = if style == "full_bleed" && !doc.metadata.cover_image.is_empty() {
                rgb::Color::new(252, 249, 242)
            } else if style == "band" {
                rgb::Color::new(252, 249, 242)
            } else {
                fg
            };

            surface.set_fill(Some(Fill {
                paint: title_color.into(),
                opacity: NormalizedF32::ONE,
                rule: Default::default(),
            }));
            let title_y = if style == "band" {
                page_h * 0.36
            } else {
                page_h * 0.30
            };
            let tw = measure_text_pt(FontFamily::Serif, true, false, 24.0, title);
            surface.draw_text(
                Point::from_xy(((page_w - tw) * 0.5).max(40.0), title_y),
                fonts.serif_bold.clone(),
                24.0,
                title,
                false,
                TextDirection::LeftToRight,
            );
            if !doc.metadata.subtitle.trim().is_empty() {
                let sw = measure_text_pt(
                    FontFamily::Serif,
                    false,
                    true,
                    13.0,
                    doc.metadata.subtitle.trim(),
                );
                surface.draw_text(
                    Point::from_xy(((page_w - sw) * 0.5).max(40.0), title_y + 28.0),
                    fonts.serif_italic.clone(),
                    13.0,
                    doc.metadata.subtitle.trim(),
                    false,
                    TextDirection::LeftToRight,
                );
            }
            surface.set_fill(None);

            if !doc.metadata.author.trim().is_empty() {
                let author_color = if style == "full_bleed" && !doc.metadata.cover_image.is_empty() {
                    rgb::Color::new(252, 249, 242)
                } else {
                    fg
                };
                surface.set_fill(Some(Fill {
                    paint: author_color.into(),
                    opacity: NormalizedF32::ONE,
                    rule: Default::default(),
                }));
                let aw = measure_text_pt(
                    FontFamily::Serif,
                    false,
                    false,
                    13.0,
                    doc.metadata.author.trim(),
                );
                surface.draw_text(
                    Point::from_xy(((page_w - aw) * 0.5).max(40.0), page_h * 0.85),
                    fonts.serif_regular.clone(),
                    13.0,
                    doc.metadata.author.trim(),
                    false,
                    TextDirection::LeftToRight,
                );
                surface.set_fill(None);
            }

            draw_watermark(
                &mut surface,
                fonts.serif_bold.clone(),
                FontFamily::Serif,
                watermark,
                page_w,
                page_h,
            );
        }
    }

    surface.finish();
    page.finish();
    Ok(())
}

fn draw_novel_spans(
    surface: &mut Surface,
    fonts: &FontSet,
    family: FontFamily,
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
        let font = fonts.pick(family, sp.bold, sp.italic);
        surface.draw_text(
            Point::from_xy(x, y),
            font,
            font_size,
            &sp.text,
            false,
            TextDirection::LeftToRight,
        );
        let w = measure_text_pt(family, sp.bold, sp.italic, font_size, &sp.text);
        if sp.underline {
            draw_hline(surface, x, y + 1.8, x + w);
        }
        if sp.strike {
            draw_hline(surface, x, y - (font_size * 0.3), x + w);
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
            width: 0.6,
            ..Default::default()
        }));
        surface.draw_path(&path);
        surface.set_stroke(None);
    }
}
