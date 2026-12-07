use crate::model::{DualColumnBlock, InlineRun, ScreenplayBlock, ScreenplayDoc};

pub fn export_fdx(doc: &ScreenplayDoc) -> String {
    let mut out = String::from(
        "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"no\" ?>\n<FinalDraft DocumentType=\"Script\" Template=\"No\" Version=\"5\">\n  <Content>\n",
    );

    for block in &doc.blocks {
        match block {
            ScreenplayBlock::Section { .. }
            | ScreenplayBlock::Synopsis { .. }
            | ScreenplayBlock::Boneyard { .. } => {}
            ScreenplayBlock::PageBreak { .. } => {
                out.push_str("    <Paragraph StartsNewPage=\"Yes\" Type=\"Action\"><Text></Text></Paragraph>\n");
            }
            ScreenplayBlock::SceneHeading {
                runs, scene_number, ..
            } => {
                let num_attr = scene_number
                    .as_ref()
                    .map(|n| format!(" Number=\"{}\"", xml_esc(n)))
                    .unwrap_or_default();
                out.push_str(&format!("    <Paragraph Type=\"Scene Heading\"{num_attr}>\n"));
                if !num_attr.is_empty() {
                    out.push_str(&format!("      <SceneProperties{num_attr}/>\n"));
                }
                write_runs(&mut out, runs, true);
                out.push_str("    </Paragraph>\n");
            }
            ScreenplayBlock::Action { runs, .. } => {
                out.push_str("    <Paragraph Type=\"Action\">\n");
                write_runs(&mut out, runs, false);
                out.push_str("    </Paragraph>\n");
            }
            ScreenplayBlock::Character {
                name, extension, ..
            } => {
                let full = if let Some(ext) = extension {
                    format!(
                        "{} ({})",
                        name.trim().to_ascii_uppercase(),
                        ext.trim().to_ascii_uppercase()
                    )
                } else {
                    name.trim().to_ascii_uppercase()
                };
                out.push_str("    <Paragraph Type=\"Character\">\n");
                out.push_str(&format!("      <Text>{}</Text>\n", xml_esc(&full)));
                out.push_str("    </Paragraph>\n");
            }
            ScreenplayBlock::Parenthetical { runs, .. } => {
                out.push_str("    <Paragraph Type=\"Parenthetical\">\n");
                write_runs(&mut out, runs, false);
                out.push_str("    </Paragraph>\n");
            }
            ScreenplayBlock::Dialogue { runs, .. } => {
                out.push_str("    <Paragraph Type=\"Dialogue\">\n");
                write_runs(&mut out, runs, false);
                out.push_str("    </Paragraph>\n");
            }
            ScreenplayBlock::Transition { runs, .. } => {
                out.push_str("    <Paragraph Type=\"Transition\">\n");
                write_runs(&mut out, runs, true);
                out.push_str("    </Paragraph>\n");
            }
            ScreenplayBlock::Centered { runs, .. } => {
                out.push_str("    <Paragraph Alignment=\"Center\" Type=\"Action\">\n");
                write_runs(&mut out, runs, false);
                out.push_str("    </Paragraph>\n");
            }
            ScreenplayBlock::Lyric { runs, .. } => {
                out.push_str("    <Paragraph Type=\"Lyrics\">\n");
                write_runs(&mut out, runs, false);
                out.push_str("    </Paragraph>\n");
            }
            ScreenplayBlock::DualDialogue { left, right, .. } => {
                out.push_str("    <Paragraph>\n      <DualDialogue>\n");
                for col in [left, right] {
                    for cb in col {
                        match cb {
                            DualColumnBlock::Character {
                                name, extension, ..
                            } => {
                                let full = if let Some(ext) = extension {
                                    format!(
                                        "{} ({})",
                                        name.trim().to_ascii_uppercase(),
                                        ext.trim().to_ascii_uppercase()
                                    )
                                } else {
                                    name.trim().to_ascii_uppercase()
                                };
                                out.push_str("        <Paragraph Type=\"Character\">\n");
                                out.push_str(&format!(
                                    "          <Text>{}</Text>\n",
                                    xml_esc(&full)
                                ));
                                out.push_str("        </Paragraph>\n");
                            }
                            DualColumnBlock::Parenthetical { runs, .. } => {
                                out.push_str("        <Paragraph Type=\"Parenthetical\">\n");
                                write_runs(&mut out, runs, false);
                                out.push_str("        </Paragraph>\n");
                            }
                            DualColumnBlock::Dialogue { runs, .. } => {
                                out.push_str("        <Paragraph Type=\"Dialogue\">\n");
                                write_runs(&mut out, runs, false);
                                out.push_str("        </Paragraph>\n");
                            }
                        }
                    }
                }
                out.push_str("      </DualDialogue>\n    </Paragraph>\n");
            }
        }
    }

    out.push_str("  </Content>\n");

    if !doc.title_page.is_empty() {
        out.push_str("  <TitlePage>\n    <Content>\n");
        for entry in &doc.title_page {
            let align = match entry.key.trim().to_ascii_lowercase().as_str() {
                "contact" => "Left",
                "draft date" | "date" | "copyright" => "Right",
                _ => "Center",
            };
            for val in &entry.values {
                out.push_str(&format!(
                    "      <Paragraph Alignment=\"{align}\"><Text>{}</Text></Paragraph>\n",
                    xml_esc(val)
                ));
            }
        }
        out.push_str("    </Content>\n  </TitlePage>\n");
    }

    out.push_str("</FinalDraft>\n");
    out
}

fn write_runs(out: &mut String, runs: &[InlineRun], uppercase: bool) {
    let mut notes = Vec::new();
    for r in runs {
        match r {
            InlineRun::Note { text } => notes.push(text.clone()),
            InlineRun::Text {
                text,
                bold,
                italic,
                underline,
                ..
            } => {
                if text.is_empty() {
                    continue;
                }
                let mut styles = Vec::new();
                if *bold {
                    styles.push("Bold");
                }
                if *italic {
                    styles.push("Italic");
                }
                if *underline {
                    styles.push("Underline");
                }
                let style_attr = if styles.is_empty() {
                    String::new()
                } else {
                    format!(" Style=\"{}\"", styles.join("+"))
                };
                let content = if uppercase {
                    text.to_ascii_uppercase()
                } else {
                    text.clone()
                };
                out.push_str(&format!(
                    "      <Text{style_attr}>{}</Text>\n",
                    xml_esc(&content)
                ));
            }
        }
    }
    for note in notes {
        out.push_str(&format!(
            "      <ScriptNote><Paragraph><Text>{}</Text></Paragraph></ScriptNote>\n",
            xml_esc(&note)
        ));
    }
}

fn xml_esc(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}
