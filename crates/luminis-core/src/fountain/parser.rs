use crate::model::{
    DualColumnBlock, InlineRun, ScreenplayBlock, ScreenplayDoc, TitlePageEntry,
};

struct IdGen(usize);
impl IdGen {
    fn next(&mut self) -> String {
        self.0 += 1;
        format!("sb-{}", self.0)
    }
}

pub fn parse_fountain(input: &str) -> ScreenplayDoc {
    let normalized = input.replace("\r\n", "\n").replace('\r', "\n");
    let mut ids = IdGen(0);

    // 1. Parse optional Title Page at top of document
    let (title_page, body_text) = parse_title_page(&normalized);

    // 2. Scan lines while extracting multi-line boneyards cleanly
    let mut blocks: Vec<ScreenplayBlock> = Vec::new();
    let lines: Vec<&str> = body_text.split('\n').collect();
    let mut i = 0;

    while i < lines.len() {
        let line = lines[i];
        let trimmed = line.trim();

        // Blank line
        if trimmed.is_empty() {
            i += 1;
            continue;
        }

        // Boneyard /* ... */
        if trimmed.starts_with("/*") {
            let mut bone = String::new();
            let first_after = trimmed.strip_prefix("/*").unwrap_or("");
            if let Some(end_idx) = first_after.find("*/") {
                bone.push_str(first_after[..end_idx].trim());
                i += 1;
            } else {
                bone.push_str(first_after);
                i += 1;
                while i < lines.len() {
                    let l = lines[i];
                    if let Some(end_idx) = l.find("*/") {
                        if !bone.is_empty() {
                            bone.push('\n');
                        }
                        bone.push_str(&l[..end_idx]);
                        i += 1;
                        break;
                    } else {
                        if !bone.is_empty() {
                            bone.push('\n');
                        }
                        bone.push_str(l);
                        i += 1;
                    }
                }
            }
            blocks.push(ScreenplayBlock::Boneyard {
                id: ids.next(),
                text: bone.trim().to_string(),
            });
            continue;
        }

        // Page break === (3 or more =)
        if trimmed.len() >= 3 && trimmed.chars().all(|c| c == '=') {
            blocks.push(ScreenplayBlock::PageBreak { id: ids.next() });
            i += 1;
            continue;
        }

        // Section # ...
        if trimmed.starts_with('#') {
            let depth = trimmed.chars().take_while(|&c| c == '#').count().min(6) as u8;
            let text = trimmed[depth as usize..].trim().to_string();
            blocks.push(ScreenplayBlock::Section {
                id: ids.next(),
                depth,
                text,
            });
            i += 1;
            continue;
        }

        // Synopsis = ...
        if trimmed.starts_with('=') && !trimmed.starts_with("==") {
            let text = trimmed.trim_start_matches('=').trim().to_string();
            blocks.push(ScreenplayBlock::Synopsis {
                id: ids.next(),
                text,
            });
            i += 1;
            continue;
        }

        // Centered > text <
        if trimmed.starts_with('>') && trimmed.ends_with('<') && trimmed.len() >= 2 {
            let inner = trimmed[1..trimmed.len() - 1].trim();
            blocks.push(ScreenplayBlock::Centered {
                id: ids.next(),
                runs: parse_inline_runs(inner),
            });
            i += 1;
            continue;
        }

        // Lyric ~ ...
        if let Some(rest) = trimmed.strip_prefix('~') {
            blocks.push(ScreenplayBlock::Lyric {
                id: ids.next(),
                runs: parse_inline_runs(rest.trim_start()),
            });
            i += 1;
            continue;
        }

        // Forced Transition > ...
        if trimmed.starts_with('>') && !trimmed.ends_with('<') {
            let inner = trimmed.trim_start_matches('>').trim();
            blocks.push(ScreenplayBlock::Transition {
                id: ids.next(),
                runs: parse_inline_runs(inner),
                forced: true,
            });
            i += 1;
            continue;
        }

        let prev_blank = i == 0 || lines[i - 1].trim().is_empty();
        let next_blank = i + 1 >= lines.len() || lines[i + 1].trim().is_empty();

        // Forced Action ! ...
        if let Some(rest) = line.strip_prefix('!') {
            blocks.push(ScreenplayBlock::Action {
                id: ids.next(),
                runs: parse_inline_runs(rest),
                forced: true,
            });
            i += 1;
            continue;
        }

        // Scene Heading: forced '.' (not '..') or standard prefix preceded by blank line
        if is_forced_scene_heading(trimmed)
            || (prev_blank && is_standard_scene_heading(trimmed))
        {
            let forced = is_forced_scene_heading(trimmed);
            let raw = if forced {
                trimmed[1..].trim()
            } else {
                trimmed
            };
            let (heading_text, scene_number) = extract_scene_number(raw);
            blocks.push(ScreenplayBlock::SceneHeading {
                id: ids.next(),
                runs: parse_inline_runs(heading_text.trim()),
                scene_number,
                forced,
            });
            i += 1;
            continue;
        }

        // Standard Transition: uppercase ending in TO: surrounded by blank lines
        if prev_blank && next_blank && is_standard_transition(trimmed) {
            blocks.push(ScreenplayBlock::Transition {
                id: ids.next(),
                runs: parse_inline_runs(trimmed),
                forced: false,
            });
            i += 1;
            continue;
        }

        // Character cue + Dialogue / Parenthetical:
        // Preceded by blank line, followed by non-blank line, and either forced '@' or uppercase cue.
        if prev_blank && !next_blank && is_character_line(trimmed) {
            let (name, extension, forced, dual) = parse_character_header(trimmed);
            let char_block = ScreenplayBlock::Character {
                id: ids.next(),
                name,
                extension,
                forced,
                dual,
            };

            let mut speech_blocks: Vec<ScreenplayBlock> = vec![char_block];
            i += 1;

            while i < lines.len() {
                let dline = lines[i];
                let dtrimmed = dline.trim();
                if dtrimmed.is_empty() {
                    // Two spaces on an empty line in Fountain continues dialogue, otherwise speech ends
                    if dline == "  " && i + 1 < lines.len() && !lines[i + 1].trim().is_empty() {
                        speech_blocks.push(ScreenplayBlock::Dialogue {
                            id: ids.next(),
                            runs: vec![InlineRun::plain("")],
                        });
                        i += 1;
                        continue;
                    }
                    break;
                }
                if dtrimmed.starts_with('(') && dtrimmed.ends_with(')') {
                    speech_blocks.push(ScreenplayBlock::Parenthetical {
                        id: ids.next(),
                        runs: parse_inline_runs(dtrimmed),
                    });
                } else {
                    speech_blocks.push(ScreenplayBlock::Dialogue {
                        id: ids.next(),
                        runs: parse_inline_runs(dline.trim_end()),
                    });
                }
                i += 1;
            }

            if dual {
                if let Some(prev_speech) = pop_previous_speech(&mut blocks) {
                    blocks.push(ScreenplayBlock::DualDialogue {
                        id: ids.next(),
                        left: to_dual_column(prev_speech),
                        right: to_dual_column(speech_blocks),
                    });
                    continue;
                }
            }

            blocks.extend(speech_blocks);
            continue;
        }

        // Default: Action paragraph (preserve single line or join? Fountain treats each non-empty line as action line; join consecutive non-blank lines into one Action block with \n or separate? Keeping single-line or soft-joined preserves Fountain structure cleanly.)
        let mut action_text = line.trim_end().to_string();
        i += 1;
        while i < lines.len() {
            let nl = lines[i];
            let nt = nl.trim();
            if nt.is_empty()
                || nt.starts_with('#')
                || (nt.starts_with('=') && !nt.starts_with("=="))
                || (nt.len() >= 3 && nt.chars().all(|c| c == '='))
                || nt.starts_with("/*")
                || nt.starts_with('>')
                || nt.starts_with('~')
                || nl.starts_with('!')
                || is_forced_scene_heading(nt)
            {
                break;
            }
            action_text.push('\n');
            action_text.push_str(nl.trim_end());
            i += 1;
        }

        blocks.push(ScreenplayBlock::Action {
            id: ids.next(),
            runs: parse_inline_runs(&action_text),
            forced: false,
        });
    }

    ScreenplayDoc { title_page, blocks }
}

fn pop_previous_speech(blocks: &mut Vec<ScreenplayBlock>) -> Option<Vec<ScreenplayBlock>> {
    let mut idx = blocks.len();
    while idx > 0 {
        idx -= 1;
        match &blocks[idx] {
            ScreenplayBlock::Dialogue { .. } | ScreenplayBlock::Parenthetical { .. } => continue,
            ScreenplayBlock::Character { .. } => {
                let tail = blocks.split_off(idx);
                return Some(tail);
            }
            _ => return None,
        }
    }
    None
}

fn to_dual_column(speech: Vec<ScreenplayBlock>) -> Vec<DualColumnBlock> {
    speech
        .into_iter()
        .filter_map(|b| match b {
            ScreenplayBlock::Character {
                id,
                name,
                extension,
                forced,
                ..
            } => Some(DualColumnBlock::Character {
                id,
                name,
                extension,
                forced,
            }),
            ScreenplayBlock::Parenthetical { id, runs } => {
                Some(DualColumnBlock::Parenthetical { id, runs })
            }
            ScreenplayBlock::Dialogue { id, runs } => Some(DualColumnBlock::Dialogue { id, runs }),
            _ => None,
        })
        .collect()
}

fn parse_title_page(input: &str) -> (Vec<TitlePageEntry>, &str) {
    let lines: Vec<&str> = input.split('\n').collect();
    let mut first_non_empty = 0;
    while first_non_empty < lines.len() && lines[first_non_empty].trim().is_empty() {
        first_non_empty += 1;
    }
    if first_non_empty >= lines.len() {
        return (Vec::new(), input);
    }
    // Check if first non-empty line is `Key: value`
    let first = lines[first_non_empty];
    if !is_title_key_line(first) {
        return (Vec::new(), input);
    }

    let mut entries: Vec<TitlePageEntry> = Vec::new();
    let mut i = first_non_empty;
    let mut consumed_bytes = 0usize;
    for l in &lines[..first_non_empty] {
        consumed_bytes += l.len() + 1;
    }

    while i < lines.len() {
        let line = lines[i];
        if line.trim().is_empty() {
            consumed_bytes += line.len() + 1;
            break;
        }
        if let Some((k, v)) = split_title_key_val(line) {
            let mut values = Vec::new();
            if !v.is_empty() {
                values.push(v);
            }
            entries.push(TitlePageEntry { key: k, values });
        } else if (line.starts_with("   ") || line.starts_with('\t')) && !entries.is_empty() {
            if let Some(last) = entries.last_mut() {
                last.values.push(line.trim().to_string());
            }
        } else {
            // Not valid title page syntax — abort title page detection
            return (Vec::new(), input);
        }
        consumed_bytes += line.len() + 1;
        i += 1;
    }

    let rest = if consumed_bytes >= input.len() {
        ""
    } else {
        &input[consumed_bytes..]
    };
    (entries, rest)
}

fn is_title_key_line(line: &str) -> bool {
    if line.starts_with(' ') || line.starts_with('\t') {
        return false;
    }
    split_title_key_val(line).is_some()
}

fn split_title_key_val(line: &str) -> Option<(String, String)> {
    let colon = line.find(':')?;
    let key = line[..colon].trim();
    if key.is_empty() || key.contains('*') || key.contains('[') {
        return None;
    }
    // Standard Fountain keys start with ASCII alphabetic character
    if !key.chars().all(|c| c.is_ascii_alphanumeric() || c == ' ' || c == '_' || c == '-') {
        return None;
    }
    let val = line[colon + 1..].trim();
    Some((key.to_string(), val.to_string()))
}

pub fn is_forced_scene_heading(trimmed: &str) -> bool {
    trimmed.starts_with('.') && !trimmed.starts_with("..") && trimmed.len() > 1
}

pub fn is_standard_scene_heading(trimmed: &str) -> bool {
    let upper = trimmed.to_ascii_uppercase();
    const PREFIXES: &[&str] = &[
        "INT./EXT.",
        "INT/EXT.",
        "I/E.",
        "INT.",
        "EXT.",
        "EST.",
        "INT ",
        "EXT ",
        "INT./EXT ",
        "INT/EXT ",
        "I/E ",
    ];
    PREFIXES.iter().any(|p| upper.starts_with(p))
}

fn extract_scene_number(raw: &str) -> (&str, Option<String>) {
    let trimmed = raw.trim_end();
    if let Some(without_end) = trimmed.strip_suffix('#') {
        if let Some(start) = without_end.rfind('#') {
            let num = without_end[start + 1..].trim();
            if !num.is_empty()
                && num
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-')
            {
                return (without_end[..start].trim_end(), Some(num.to_string()));
            }
        }
    }
    (raw, None)
}

pub fn is_standard_transition(trimmed: &str) -> bool {
    let has_lower = trimmed.chars().any(|c| c.is_ascii_lowercase());
    !has_lower && trimmed.ends_with("TO:")
}

fn is_character_line(trimmed: &str) -> bool {
    if trimmed.starts_with('@') && trimmed.len() > 1 {
        return true;
    }
    // Strip trailing ^ for dual dialogue check
    let check = trimmed.trim_end_matches('^').trim();
    if check.is_empty() {
        return false;
    }
    // Must have at least one uppercase letter and no lowercase letters (outside parenthetical extensions)
    let base = if let Some(p_start) = check.find('(') {
        check[..p_start].trim()
    } else {
        check
    };
    if base.is_empty() {
        return false;
    }
    let has_upper = base.chars().any(|c| c.is_ascii_uppercase());
    let has_lower = base.chars().any(|c| c.is_ascii_lowercase());
    has_upper && !has_lower
}

fn parse_character_header(trimmed: &str) -> (String, Option<String>, bool, bool) {
    let forced = trimmed.starts_with('@');
    let mut work = if forced {
        trimmed[1..].trim()
    } else {
        trimmed
    };
    let dual = work.ends_with('^');
    if dual {
        work = work.trim_end_matches('^').trim();
    }

    if let Some(paren_start) = work.find('(') {
        if work.ends_with(')') && paren_start > 0 {
            let name = work[..paren_start].trim().to_string();
            let ext = work[paren_start + 1..work.len() - 1].trim().to_string();
            return (
                name,
                if ext.is_empty() { None } else { Some(ext) },
                forced,
                dual,
            );
        }
    }
    (work.to_string(), None, forced, dual)
}

/// Parses inline Fountain emphasis (`***`, `**`, `*`, `_`) and inline notes `[[...]]`.
pub fn parse_inline_runs(input: &str) -> Vec<InlineRun> {
    let mut runs: Vec<InlineRun> = Vec::new();
    let mut buf = String::new();
    let mut bold = false;
    let mut italic = false;
    let mut underline = false;

    let flush_buf = |buf: &mut String,
                     runs: &mut Vec<InlineRun>,
                     bold: bool,
                     italic: bool,
                     underline: bool| {
        if !buf.is_empty() {
            let text = std::mem::take(buf);
            if let Some(InlineRun::Text {
                text: prev,
                bold: pb,
                italic: pi,
                underline: pu,
                strike: ps,
            }) = runs.last_mut()
            {
                if *pb == bold && *pi == italic && *pu == underline && !*ps {
                    prev.push_str(&text);
                    return;
                }
            }
            runs.push(InlineRun::Text {
                text,
                bold,
                italic,
                underline,
                strike: false,
            });
        }
    };

    let bytes = input.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        // Escaped marker \* or \_ or \[
        if bytes[i] == b'\\' && i + 1 < bytes.len() {
            let next = bytes[i + 1];
            if next == b'*' || next == b'_' || next == b'[' || next == b']' || next == b'\\' {
                buf.push(next as char);
                i += 2;
                continue;
            }
        }

        // Inline Note [[ ... ]]
        if input[i..].starts_with("[[") {
            if let Some(close_rel) = input[i + 2..].find("]]") {
                flush_buf(&mut buf, &mut runs, bold, italic, underline);
                let note_text = input[i + 2..i + 2 + close_rel].trim().to_string();
                runs.push(InlineRun::Note { text: note_text });
                i += 2 + close_rel + 2;
                continue;
            }
        }

        // *** bold+italic toggle
        if input[i..].starts_with("***") {
            if (bold && italic) || has_closing(&input[i + 3..], "***") {
                flush_buf(&mut buf, &mut runs, bold, italic, underline);
                bold = !bold;
                italic = !italic;
                i += 3;
                continue;
            }
        }

        // ** bold toggle
        if input[i..].starts_with("**") {
            if bold || has_closing(&input[i + 2..], "**") {
                flush_buf(&mut buf, &mut runs, bold, italic, underline);
                bold = !bold;
                i += 2;
                continue;
            }
        }

        // * italic toggle
        if bytes[i] == b'*' {
            if italic || has_closing(&input[i + 1..], "*") {
                flush_buf(&mut buf, &mut runs, bold, italic, underline);
                italic = !italic;
                i += 1;
                continue;
            }
        }

        // _ underline toggle
        if bytes[i] == b'_' {
            if underline || has_closing(&input[i + 1..], "_") {
                flush_buf(&mut buf, &mut runs, bold, italic, underline);
                underline = !underline;
                i += 1;
                continue;
            }
        }

        // Regular UTF-8 char
        let ch = input[i..].chars().next().unwrap();
        buf.push(ch);
        i += ch.len_utf8();
    }

    flush_buf(&mut buf, &mut runs, bold, italic, underline);
    if runs.is_empty() {
        runs.push(InlineRun::plain(""));
    }
    runs
}

fn has_closing(haystack: &str, marker: &str) -> bool {
    if let Some(nl) = haystack.find('\n') {
        haystack[..nl].contains(marker)
    } else {
        haystack.contains(marker)
    }
}
