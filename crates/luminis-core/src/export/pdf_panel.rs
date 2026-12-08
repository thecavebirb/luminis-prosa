use krilla::color::rgb;
use krilla::page::PageSettings;
use krilla::Document;

use crate::export::fonts::{
    draw_colored_text, draw_hline, draw_watermark, measure_text_pt, FontFamily, FontSet,
};
use crate::model::{PanelFormat, PanelScriptDoc, PaperSize};
use crate::pagination::{
    count_panel_stats, paginate_panel_script, panel_title_header_string, paper_dimensions_pt,
    wrap_courier_text, PanelPageCmd, PANEL_BODY_SIZE, PANEL_MARGIN_L, PANEL_MARGIN_R,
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
    let (page_w, page_h) = paper_dimensions_pt(opts.paper);

    let mut pdf = Document::new();

    if opts.include_title_page {
        render_title_page(&mut pdf, &fonts, doc, page_w, page_h, opts.watermark.as_deref())?;
    }

    render_panel_pages(&mut pdf, &fonts, doc, opts)?;

    pdf.finish()
        .map_err(|e| format!("Failed to finalize panel script PDF: {e:?}"))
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

    let full_title = panel_title_header_string(doc);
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
        Some(rule),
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

    let st = count_panel_stats(doc);
    let unit_label = match doc.format {
        PanelFormat::Comic => "Comic Pages",
        PanelFormat::Webtoon => "Episodes",
    };
    let stats = [
        format!("{unit_label}: {}", st.container_count),
        format!("Total Panels: {}", st.panel_count),
        format!("Balloons / Captions: {}  ·  SFX: {}", st.balloon_count, st.sfx_count),
        format!("Script Words: {}", st.word_count),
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

fn render_panel_pages(
    pdf: &mut Document,
    fonts: &FontSet,
    doc: &PanelScriptDoc,
    opts: &PanelPdfOptions,
) -> Result<(), String> {
    let paginated = paginate_panel_script(doc, opts.paper, opts.page_break_per_comic_page);
    let page_w = paginated.page_w;
    let page_h = paginated.page_h;
    let content_w = page_w - PANEL_MARGIN_L - PANEL_MARGIN_R;

    let ink = rgb::Color::new(20, 20, 22);
    let muted = rgb::Color::new(105, 105, 110);
    let rule_light = rgb::Color::new(205, 204, 198);

    let settings =
        PageSettings::from_wh(page_w, page_h).ok_or_else(|| "Invalid page size".to_string())?;

    for (idx, cmds) in paginated.pages.into_iter().enumerate() {
        let page_num = idx + 1;
        let mut page = pdf.start_page_with(settings.clone());
        let mut surface = page.surface();

        draw_colored_text(
            &mut surface,
            fonts.courier_regular.clone(),
            9.5,
            PANEL_MARGIN_L,
            38.0,
            &paginated.running_header,
            muted,
        );
        let p_str = page_num.to_string();
        let pw = measure_text_pt(FontFamily::Courier, false, false, 9.5, &p_str);
        draw_colored_text(
            &mut surface,
            fonts.courier_regular.clone(),
            9.5,
            page_w - PANEL_MARGIN_R - pw,
            38.0,
            &p_str,
            muted,
        );

        for cmd in cmds {
            match cmd {
                PanelPageCmd::ScriptTitle { y, text } => {
                    draw_colored_text(
                        &mut surface,
                        fonts.courier_bold.clone(),
                        15.0,
                        PANEL_MARGIN_L,
                        y,
                        &text,
                        ink,
                    );
                }
                PanelPageCmd::PageHeading { y, text } => {
                    draw_colored_text(
                        &mut surface,
                        fonts.courier_bold.clone(),
                        13.5,
                        PANEL_MARGIN_L,
                        y,
                        &text,
                        ink,
                    );
                    let w = measure_text_pt(FontFamily::Courier, true, false, 13.5, &text);
                    draw_hline(
                        &mut surface,
                        PANEL_MARGIN_L,
                        y + 2.2,
                        PANEL_MARGIN_L + w,
                        1.0,
                        Some(ink),
                    );
                }
                PanelPageCmd::HookLine { y, text } => {
                    draw_colored_text(
                        &mut surface,
                        fonts.courier_italic.clone(),
                        10.5,
                        PANEL_MARGIN_L,
                        y,
                        &text,
                        muted,
                    );
                }
                PanelPageCmd::PanelFirstLine { y, label, text } => {
                    draw_colored_text(
                        &mut surface,
                        fonts.courier_bold.clone(),
                        PANEL_BODY_SIZE,
                        PANEL_MARGIN_L,
                        y,
                        &label,
                        ink,
                    );
                    let lw = measure_text_pt(
                        FontFamily::Courier,
                        true,
                        false,
                        PANEL_BODY_SIZE,
                        &label,
                    );
                    draw_colored_text(
                        &mut surface,
                        fonts.courier_regular.clone(),
                        PANEL_BODY_SIZE,
                        PANEL_MARGIN_L + lw,
                        y,
                        &text,
                        ink,
                    );
                }
                PanelPageCmd::BodyLine { y, text } => {
                    draw_colored_text(
                        &mut surface,
                        fonts.courier_regular.clone(),
                        PANEL_BODY_SIZE,
                        PANEL_MARGIN_L,
                        y,
                        &text,
                        ink,
                    );
                }
                PanelPageCmd::ScrollGap { y, label } => {
                    let badge = format!("[ {} ]", label.to_ascii_uppercase());
                    let bw = measure_text_pt(FontFamily::Courier, true, false, 9.5, &badge);
                    let cx = PANEL_MARGIN_L + (content_w - bw) * 0.5;
                    draw_hline(
                        &mut surface,
                        PANEL_MARGIN_L + 24.0,
                        y - 3.0,
                        cx - 8.0,
                        0.5,
                        Some(rule_light),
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
                        page_w - PANEL_MARGIN_R - 24.0,
                        0.5,
                        Some(rule_light),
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
