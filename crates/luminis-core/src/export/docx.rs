use std::io::{Cursor, Write};

use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

use crate::model::{
    DualColumnBlock, InlineRun, NovelBlock, NovelDoc, NovelLayout, PaperSize, ScreenplayBlock,
    ScreenplayDoc,
};

pub fn export_screenplay_docx(doc: &ScreenplayDoc, paper: PaperSize) -> Result<Vec<u8>, String> {
    let mut body = String::new();

    if !doc.title_page.is_empty() {
        for entry in &doc.title_page {
            let joined = entry.values.join(" / ");
            body.push_str(&docx_para_simple(
                "Courier Prime",
                24,
                0,
                0,
                "center",
                &[InlineRun::Text {
                    text: format!("{}: {}", entry.key, joined),
                    bold: entry.key.eq_ignore_ascii_case("title"),
                    italic: false,
                    underline: false,
                    strike: false,
                }],
                false,
            ));
        }
        body.push_str("<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>\n");
    }

    for block in &doc.blocks {
        match block {
            ScreenplayBlock::Section { .. }
            | ScreenplayBlock::Synopsis { .. }
            | ScreenplayBlock::Boneyard { .. } => {}
            ScreenplayBlock::PageBreak { .. } => {
                body.push_str("<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>\n");
            }
            ScreenplayBlock::SceneHeading {
                runs, scene_number, ..
            } => {
                let mut r2 = upper_runs(runs);
                if let Some(num) = scene_number {
                    r2.push(InlineRun::plain(format!("  [#{num}#]")));
                }
                body.push_str(&docx_para_simple(
                    "Courier Prime",
                    24,
                    0,
                    0,
                    "left",
                    &r2,
                    true,
                ));
            }
            ScreenplayBlock::Action { runs, .. } => {
                body.push_str(&docx_para_simple("Courier Prime", 24, 0, 0, "left", runs, false));
            }
            ScreenplayBlock::Character {
                name, extension, ..
            } => {
                let label = if let Some(ext) = extension {
                    format!(
                        "{} ({})",
                        name.trim().to_ascii_uppercase(),
                        ext.trim().to_ascii_uppercase()
                    )
                } else {
                    name.trim().to_ascii_uppercase()
                };
                body.push_str(&docx_para_simple(
                    "Courier Prime",
                    24,
                    3168,
                    0,
                    "left",
                    &[InlineRun::plain(label)],
                    false,
                ));
            }
            ScreenplayBlock::Parenthetical { runs, .. } => {
                body.push_str(&docx_para_simple(
                    "Courier Prime",
                    24,
                    2304,
                    2160,
                    "left",
                    runs,
                    false,
                ));
            }
            ScreenplayBlock::Dialogue { runs, .. } | ScreenplayBlock::Lyric { runs, .. } => {
                body.push_str(&docx_para_simple(
                    "Courier Prime",
                    24,
                    1440,
                    2160,
                    "left",
                    runs,
                    false,
                ));
            }
            ScreenplayBlock::Transition { runs, .. } => {
                body.push_str(&docx_para_simple(
                    "Courier Prime",
                    24,
                    0,
                    0,
                    "right",
                    &upper_runs(runs),
                    false,
                ));
            }
            ScreenplayBlock::Centered { runs, .. } => {
                body.push_str(&docx_para_simple(
                    "Courier Prime",
                    24,
                    0,
                    0,
                    "center",
                    runs,
                    false,
                ));
            }
            ScreenplayBlock::DualDialogue { left, right, .. } => {
                body.push_str(&build_dual_table(left, right));
            }
        }
    }

    let (w_twips, h_twips) = match paper {
        PaperSize::UsLetter => (12240, 15840),
        PaperSize::A4 => (11906, 16838),
    };
    let sect_pr = format!(
        "<w:sectPr><w:pgSz w:w=\"{w_twips}\" w:h=\"{h_twips}\"/><w:pgMar w:top=\"1440\" w:right=\"1440\" w:bottom=\"1440\" w:left=\"2160\" w:header=\"720\" w:footer=\"720\" w:gutter=\"0\"/></w:sectPr>"
    );

    let header_text = String::new();
    package_docx(&body, &sect_pr, &header_text)
}

pub fn export_novel_docx(doc: &NovelDoc, layout: NovelLayout) -> Result<Vec<u8>, String> {
    let is_shunn = matches!(layout, NovelLayout::Shunn | NovelLayout::ShortStory);
    let font_name = if is_shunn {
        "Courier Prime"
    } else {
        "Georgia"
    };
    let font_half_pt = if is_shunn { 24 } else { 22 };
    let line_twips = if is_shunn { 480 } else { 312 };
    let indent_twips = if is_shunn { 720 } else { 360 };

    let mut body = String::new();

    if !doc.metadata.title.trim().is_empty() {
        body.push_str(&docx_para_novel(
            font_name,
            if is_shunn { 24 } else { 40 },
            0,
            "center",
            line_twips,
            &[InlineRun::Text {
                text: doc.metadata.title.trim().to_string(),
                bold: !is_shunn,
                italic: false,
                underline: false,
                strike: false,
            }],
            false,
        ));
        if !doc.metadata.author.trim().is_empty() {
            body.push_str(&docx_para_novel(
                font_name,
                font_half_pt,
                0,
                "center",
                line_twips,
                &[InlineRun::plain(format!("by {}", doc.metadata.author.trim()))],
                false,
            ));
        }
        body.push_str("<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>\n");
    }

    let mut suppress_indent = true;
    for block in &doc.blocks {
        match block {
            NovelBlock::ChapterHeading { text, .. } => {
                body.push_str(&docx_para_novel(
                    font_name,
                    if is_shunn { 24 } else { 32 },
                    0,
                    "center",
                    line_twips,
                    &[InlineRun::Text {
                        text: text.trim().to_string(),
                        bold: !is_shunn,
                        italic: false,
                        underline: false,
                        strike: false,
                    }],
                    true,
                ));
                suppress_indent = true;
            }
            NovelBlock::SceneHeading { text, .. } => {
                body.push_str(&docx_para_novel(
                    font_name,
                    font_half_pt,
                    0,
                    "left",
                    line_twips,
                    &[InlineRun::Text {
                        text: text.trim().to_string(),
                        bold: false,
                        italic: true,
                        underline: false,
                        strike: false,
                    }],
                    false,
                ));
                suppress_indent = true;
            }
            NovelBlock::SceneBreak { .. } => {
                let mark = if is_shunn { "#" } else { "* * *" };
                body.push_str(&docx_para_novel(
                    font_name,
                    font_half_pt,
                    0,
                    "center",
                    line_twips,
                    &[InlineRun::plain(mark)],
                    false,
                ));
                suppress_indent = true;
            }
            NovelBlock::Paragraph { runs, .. } => {
                let first_indent = if suppress_indent { 0 } else { indent_twips };
                suppress_indent = false;
                body.push_str(&docx_para_novel(
                    font_name,
                    font_half_pt,
                    first_indent,
                    "left",
                    line_twips,
                    runs,
                    false,
                ));
            }
            NovelBlock::BlockQuote { runs, .. } => {
                body.push_str(&docx_para_novel(
                    font_name,
                    font_half_pt,
                    480,
                    "left",
                    line_twips,
                    runs,
                    false,
                ));
                suppress_indent = true;
            }
            NovelBlock::Boneyard { .. } => {}
        }
    }

    let sect_pr = if is_shunn {
        "<w:sectPr><w:pgSz w:w=\"12240\" w:h=\"15840\"/><w:pgMar w:top=\"1440\" w:right=\"1440\" w:bottom=\"1440\" w:left=\"1440\" w:header=\"720\" w:footer=\"720\" w:gutter=\"0\"/></w:sectPr>"
    } else {
        // 6x9 trade book page in twips (8640 x 12960)
        "<w:sectPr><w:pgSz w:w=\"8640\" w:h=\"12960\"/><w:pgMar w:top=\"1080\" w:right=\"1080\" w:bottom=\"1080\" w:left=\"1080\" w:header=\"720\" w:footer=\"720\" w:gutter=\"0\"/></w:sectPr>"
    };

    package_docx(&body, sect_pr, doc.metadata.title.trim())
}

fn build_dual_table(left: &[DualColumnBlock], right: &[DualColumnBlock]) -> String {
    let render_col = |col: &[DualColumnBlock]| -> String {
        let mut s = String::new();
        for b in col {
            match b {
                DualColumnBlock::Character {
                    name, extension, ..
                } => {
                    let label = if let Some(ext) = extension {
                        format!(
                            "{} ({})",
                            name.trim().to_ascii_uppercase(),
                            ext.trim().to_ascii_uppercase()
                        )
                    } else {
                        name.trim().to_ascii_uppercase()
                    };
                    s.push_str(&docx_para_simple(
                        "Courier Prime",
                        24,
                        720,
                        0,
                        "left",
                        &[InlineRun::plain(label)],
                        false,
                    ));
                }
                DualColumnBlock::Parenthetical { runs, .. } => {
                    s.push_str(&docx_para_simple(
                        "Courier Prime",
                        24,
                        480,
                        0,
                        "left",
                        runs,
                        false,
                    ));
                }
                DualColumnBlock::Dialogue { runs, .. } => {
                    s.push_str(&docx_para_simple(
                        "Courier Prime",
                        24,
                        0,
                        0,
                        "left",
                        runs,
                        false,
                    ));
                }
            }
        }
        if s.is_empty() {
            s.push_str("<w:p/>");
        }
        s
    };

    format!(
        "<w:tbl><w:tblPr><w:tblW w:w=\"8640\" w:type=\"dxa\"/><w:tblBorders><w:top w:val=\"none\"/><w:left w:val=\"none\"/><w:bottom w:val=\"none\"/><w:right w:val=\"none\"/><w:insideH w:val=\"none\"/><w:insideV w:val=\"none\"/></w:tblBorders></w:tblPr><w:tr><w:tc><w:tcPr><w:tcW w:w=\"4320\" w:type=\"dxa\"/></w:tcPr>{}</w:tc><w:tc><w:tcPr><w:tcW w:w=\"4320\" w:type=\"dxa\"/></w:tcPr>{}</w:tc></w:tr></w:tbl>\n",
        render_col(left),
        render_col(right)
    )
}

fn docx_para_simple(
    font: &str,
    size_half_pt: u16,
    left_twips: u32,
    right_twips: u32,
    align: &str,
    runs: &[InlineRun],
    bold_override: bool,
) -> String {
    let jc = match align {
        "center" => "<w:jc w:val=\"center\"/>",
        "right" => "<w:jc w:val=\"right\"/>",
        _ => "",
    };
    let runs_xml = runs_to_docx_xml(font, size_half_pt, runs, bold_override);
    format!(
        "<w:p><w:pPr>{jc}<w:spacing w:before=\"120\" w:after=\"120\" w:line=\"240\" w:lineRule=\"auto\"/><w:ind w:left=\"{left_twips}\" w:right=\"{right_twips}\"/></w:pPr>{runs_xml}</w:p>\n"
    )
}

fn docx_para_novel(
    font: &str,
    size_half_pt: u16,
    first_line_twips: u32,
    align: &str,
    line_twips: u32,
    runs: &[InlineRun],
    page_break_before: bool,
) -> String {
    let jc = match align {
        "center" => "<w:jc w:val=\"center\"/>",
        "right" => "<w:jc w:val=\"right\"/>",
        _ => "",
    };
    let pb = if page_break_before {
        "<w:pageBreakBefore/>"
    } else {
        ""
    };
    let runs_xml = runs_to_docx_xml(font, size_half_pt, runs, false);
    format!(
        "<w:p><w:pPr>{pb}{jc}<w:spacing w:before=\"0\" w:after=\"0\" w:line=\"{line_twips}\" w:lineRule=\"auto\"/><w:ind w:firstLine=\"{first_line_twips}\"/></w:pPr>{runs_xml}</w:p>\n"
    )
}

fn runs_to_docx_xml(
    font: &str,
    size_half_pt: u16,
    runs: &[InlineRun],
    bold_override: bool,
) -> String {
    let mut out = String::new();
    for r in runs {
        if let InlineRun::Text {
            text,
            bold,
            italic,
            underline,
            strike,
        } = r
        {
            if text.is_empty() {
                continue;
            }
            let mut rpr = format!(
                "<w:rFonts w:ascii=\"{font}\" w:hAnsi=\"{font}\" w:cs=\"{font}\"/><w:sz w:val=\"{size_half_pt}\"/><w:szCs w:val=\"{size_half_pt}\"/>"
            );
            if *bold || bold_override {
                rpr.push_str("<w:b/>");
            }
            if *italic {
                rpr.push_str("<w:i/>");
            }
            if *underline {
                rpr.push_str("<w:u w:val=\"single\"/>");
            }
            if *strike {
                rpr.push_str("<w:strike/>");
            }
            out.push_str(&format!(
                "<w:r><w:rPr>{rpr}</w:rPr><w:t xml:space=\"preserve\">{}</w:t></w:r>",
                xml_esc(text)
            ));
        }
    }
    if out.is_empty() {
        out.push_str("<w:r><w:t></w:t></w:r>");
    }
    out
}

fn upper_runs(runs: &[InlineRun]) -> Vec<InlineRun> {
    runs.iter()
        .map(|r| match r {
            InlineRun::Text {
                text,
                bold,
                italic,
                underline,
                strike,
            } => InlineRun::Text {
                text: text.to_ascii_uppercase(),
                bold: *bold,
                italic: *italic,
                underline: *underline,
                strike: *strike,
            },
            InlineRun::Note { text } => InlineRun::Note { text: text.clone() },
        })
        .collect()
}

fn package_docx(body: &str, sect_pr: &str, title_meta: &str) -> Result<Vec<u8>, String> {
    let mut buf = Cursor::new(Vec::new());
    let mut zip = ZipWriter::new(&mut buf);
    let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);

    zip.start_file("[Content_Types].xml", opts).map_err(err)?;
    zip.write_all(
        br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>
"#,
    )
    .map_err(err)?;

    zip.start_file("_rels/.rels", opts).map_err(err)?;
    zip.write_all(
        br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>
"#,
    )
    .map_err(err)?;

    zip.start_file("word/_rels/document.xml.rels", opts)
        .map_err(err)?;
    zip.write_all(
        br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>
"#,
    )
    .map_err(err)?;

    zip.start_file("word/styles.xml", opts).map_err(err)?;
    zip.write_all(
        br#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
</w:styles>
"#,
    )
    .map_err(err)?;

    zip.start_file("word/document.xml", opts).map_err(err)?;
    let _ = title_meta;
    let doc_xml = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
{body}{sect_pr}
  </w:body>
</w:document>
"#
    );
    zip.write_all(doc_xml.as_bytes()).map_err(err)?;

    zip.finish().map_err(err)?;
    Ok(buf.into_inner())
}

fn xml_esc(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn err<E: std::fmt::Display>(e: E) -> String {
    format!("DOCX archive error: {e}")
}
