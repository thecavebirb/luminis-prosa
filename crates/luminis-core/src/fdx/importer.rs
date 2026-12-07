use quick_xml::events::Event;
use quick_xml::{Reader, XmlVersion};

use crate::model::{
    DualColumnBlock, InlineRun, ScreenplayBlock, ScreenplayDoc, TitlePageEntry,
};

struct IdGen(usize);
impl IdGen {
    fn next(&mut self) -> String {
        self.0 += 1;
        format!("fdx-{}", self.0)
    }
}

pub fn import_fdx(xml: &str) -> Result<ScreenplayDoc, String> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(false);

    let mut ids = IdGen(0);
    let mut doc = ScreenplayDoc::default();

    let mut in_content = false;
    let mut in_title_page = false;
    let mut in_dual = false;
    let mut dual_left: Vec<DualColumnBlock> = Vec::new();
    let mut dual_right: Vec<DualColumnBlock> = Vec::new();
    let mut dual_col_index: usize = 0;

    let mut cur_para_type: Option<String> = None;
    let mut cur_scene_number: Option<String> = None;
    let mut cur_align: Option<String> = None;
    let mut cur_runs: Vec<InlineRun> = Vec::new();

    let mut in_text = false;
    let mut text_bold = false;
    let mut text_italic = false;
    let mut text_underline = false;
    let mut text_buf = String::new();

    let mut in_script_note = false;
    let mut note_buf = String::new();

    let mut title_lines: Vec<(String, String)> = Vec::new();

    loop {
        match reader.read_event() {
            Ok(Event::Start(e)) => {
                let name = e.name().as_ref().to_string();
                match name.as_str() {
                    "Content" => {
                        if !in_title_page {
                            in_content = true;
                        }
                    }
                    "TitlePage" => in_title_page = true,
                    "DualDialogue" => {
                        in_dual = true;
                        dual_left.clear();
                        dual_right.clear();
                        dual_col_index = 0;
                    }
                    "Paragraph" => {
                        if in_content || in_title_page {
                            cur_para_type = get_attr(&e, "Type");
                            cur_scene_number = get_attr(&e, "Number");
                            cur_align = get_attr(&e, "Alignment");
                            cur_runs.clear();
                        }
                    }
                    "SceneProperties" => {
                        if let Some(num) = get_attr(&e, "Number") {
                            if cur_scene_number.is_none() {
                                cur_scene_number = Some(num);
                            }
                        }
                    }
                    "Text" => {
                        in_text = true;
                        text_buf.clear();
                        let style = get_attr(&e, "Style").unwrap_or_default();
                        text_bold = style.contains("Bold");
                        text_italic = style.contains("Italic");
                        text_underline = style.contains("Underline");
                    }
                    "ScriptNote" => {
                        in_script_note = true;
                        note_buf.clear();
                    }
                    _ => {}
                }
            }
            Ok(Event::Empty(e)) => {
                let name = e.name().as_ref().to_string();
                if name == "SceneProperties" {
                    if let Some(num) = get_attr(&e, "Number") {
                        if cur_scene_number.is_none() {
                            cur_scene_number = Some(num);
                        }
                    }
                }
            }
            Ok(Event::Text(e)) => {
                let raw = e.xml_content(XmlVersion::Implicit1_0);
                let decoded = quick_xml::escape::unescape(&raw)
                    .map_err(|err| format!("FDX XML text decode error: {err}"))?;
                if in_script_note {
                    note_buf.push_str(&decoded);
                } else if in_text {
                    text_buf.push_str(&decoded);
                }
            }
            Ok(Event::End(e)) => {
                let name = e.name().as_ref().to_string();
                match name.as_str() {
                    "Text" => {
                        if in_text {
                            if !text_buf.is_empty() {
                                cur_runs.push(InlineRun::Text {
                                    text: std::mem::take(&mut text_buf),
                                    bold: text_bold,
                                    italic: text_italic,
                                    underline: text_underline,
                                    strike: false,
                                });
                            }
                            in_text = false;
                        }
                    }
                    "ScriptNote" => {
                        if in_script_note {
                            let trimmed = note_buf.trim().to_string();
                            if !trimmed.is_empty() {
                                cur_runs.push(InlineRun::Note { text: trimmed });
                            }
                            in_script_note = false;
                        }
                    }
                    "Paragraph" => {
                        if in_title_page {
                            let plain = runs_plain(&cur_runs).trim().to_string();
                            if !plain.is_empty() {
                                let align = cur_align.clone().unwrap_or_default();
                                title_lines.push((align, plain));
                            }
                        } else if in_content {
                            let ptype = cur_para_type.take().unwrap_or_else(|| "Action".to_string());
                            let runs = if cur_runs.is_empty() {
                                vec![InlineRun::plain("")]
                            } else {
                                std::mem::take(&mut cur_runs)
                            };
                            if in_dual {
                                if ptype == "Character" && !dual_left.is_empty() {
                                    dual_col_index = 1;
                                }
                                if let Some(dcb) = to_dual_col_block(&mut ids, &ptype, runs) {
                                    if dual_col_index == 0 {
                                        dual_left.push(dcb);
                                    } else {
                                        dual_right.push(dcb);
                                    }
                                }
                            } else {
                                let block = build_block(
                                    &mut ids,
                                    &ptype,
                                    runs,
                                    cur_scene_number.take(),
                                    cur_align.take(),
                                );
                                doc.blocks.push(block);
                            }
                        }
                    }
                    "DualDialogue" => {
                        if in_dual {
                            doc.blocks.push(ScreenplayBlock::DualDialogue {
                                id: ids.next(),
                                left: std::mem::take(&mut dual_left),
                                right: std::mem::take(&mut dual_right),
                            });
                            in_dual = false;
                        }
                    }
                    "Content" => {
                        if !in_title_page {
                            in_content = false;
                        }
                    }
                    "TitlePage" => {
                        in_title_page = false;
                    }
                    _ => {}
                }
            }
            Ok(Event::Eof) => break,
            Err(e) => return Err(format!("Failed to parse FDX XML: {e}")),
            _ => {}
        }
    }

    if !title_lines.is_empty() {
        doc.title_page = parse_fdx_title_lines(&title_lines);
    }

    Ok(doc)
}

fn parse_fdx_title_lines(lines: &[(String, String)]) -> Vec<TitlePageEntry> {
    let mut entries = Vec::new();
    let mut center_lines = Vec::new();
    let mut left_lines = Vec::new();
    let mut right_lines = Vec::new();

    for (align, text) in lines {
        match align.as_str() {
            "Left" => left_lines.push(text.clone()),
            "Right" => right_lines.push(text.clone()),
            _ => center_lines.push(text.clone()),
        }
    }

    if !center_lines.is_empty() {
        entries.push(TitlePageEntry {
            key: "Title".to_string(),
            values: vec![center_lines[0].clone()],
        });
        if center_lines.len() >= 2 {
            entries.push(TitlePageEntry {
                key: "Credit".to_string(),
                values: vec![center_lines[1].clone()],
            });
        }
        if center_lines.len() >= 3 {
            entries.push(TitlePageEntry {
                key: "Author".to_string(),
                values: center_lines[2..].to_vec(),
            });
        }
    }
    if !left_lines.is_empty() {
        entries.push(TitlePageEntry {
            key: "Contact".to_string(),
            values: left_lines,
        });
    }
    if !right_lines.is_empty() {
        entries.push(TitlePageEntry {
            key: "Draft date".to_string(),
            values: right_lines,
        });
    }
    entries
}

fn get_attr(e: &quick_xml::events::BytesStart<'_>, target: &str) -> Option<String> {
    for attr in e.attributes().flatten() {
        if attr.key.as_ref() == target {
            if let Ok(val) = attr.normalized_value(XmlVersion::Implicit1_0) {
                return Some(val.into_owned());
            }
        }
    }
    None
}

fn runs_plain(runs: &[InlineRun]) -> String {
    let mut s = String::new();
    for r in runs {
        if let InlineRun::Text { text, .. } = r {
            s.push_str(text);
        }
    }
    s
}

fn split_character(raw: &str) -> (String, Option<String>) {
    let t = raw.trim();
    if let Some(p) = t.find('(') {
        if t.ends_with(')') && p > 0 {
            let name = t[..p].trim().to_string();
            let ext = t[p + 1..t.len() - 1].trim().to_string();
            return (name, if ext.is_empty() { None } else { Some(ext) });
        }
    }
    (t.to_string(), None)
}

fn to_dual_col_block(
    ids: &mut IdGen,
    ptype: &str,
    runs: Vec<InlineRun>,
) -> Option<DualColumnBlock> {
    match ptype {
        "Character" => {
            let (name, extension) = split_character(&runs_plain(&runs));
            Some(DualColumnBlock::Character {
                id: ids.next(),
                name,
                extension,
                forced: false,
            })
        }
        "Parenthetical" => Some(DualColumnBlock::Parenthetical {
            id: ids.next(),
            runs,
        }),
        "Dialogue" => Some(DualColumnBlock::Dialogue {
            id: ids.next(),
            runs,
        }),
        _ => None,
    }
}

fn build_block(
    ids: &mut IdGen,
    ptype: &str,
    runs: Vec<InlineRun>,
    scene_number: Option<String>,
    align: Option<String>,
) -> ScreenplayBlock {
    if align.as_deref() == Some("Center") && ptype == "Action" {
        return ScreenplayBlock::Centered {
            id: ids.next(),
            runs,
        };
    }
    match ptype {
        "Scene Heading" => ScreenplayBlock::SceneHeading {
            id: ids.next(),
            runs,
            scene_number,
            forced: false,
        },
        "Character" => {
            let (name, extension) = split_character(&runs_plain(&runs));
            ScreenplayBlock::Character {
                id: ids.next(),
                name,
                extension,
                forced: false,
                dual: false,
            }
        }
        "Parenthetical" => ScreenplayBlock::Parenthetical {
            id: ids.next(),
            runs,
        },
        "Dialogue" => ScreenplayBlock::Dialogue {
            id: ids.next(),
            runs,
        },
        "Transition" => ScreenplayBlock::Transition {
            id: ids.next(),
            runs,
            forced: false,
        },
        "Lyrics" => ScreenplayBlock::Lyric {
            id: ids.next(),
            runs,
        },
        _ => ScreenplayBlock::Action {
            id: ids.next(),
            runs,
            forced: false,
        },
    }
}
