use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RedlineSegmentKind {
    Equal,
    Insert,
    Delete,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RedlineSegment {
    pub kind: RedlineSegmentKind,
    pub text: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RedlineParagraph {
    pub changed: bool,
    pub segments: Vec<RedlineSegment>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RedlineDiff {
    pub words_added: usize,
    pub words_removed: usize,
    pub changed_paragraphs: usize,
    pub total_paragraphs: usize,
    pub paragraphs: Vec<RedlineParagraph>,
}

/// Computes a paragraph-aligned, word-level redline diff between `old_text` and `new_text`.
pub fn diff_text_redline(old_text: &str, new_text: &str) -> RedlineDiff {
    let old_lines = split_paragraphs(old_text);
    let new_lines = split_paragraphs(new_text);

    let line_ops = lcs_diff(&old_lines, &new_lines);

    let mut paragraphs: Vec<RedlineParagraph> = Vec::new();
    let mut words_added = 0usize;
    let mut words_removed = 0usize;

    let mut i = 0;
    while i < line_ops.len() {
        match &line_ops[i] {
            DiffOp::Equal(line) => {
                paragraphs.push(RedlineParagraph {
                    changed: false,
                    segments: vec![RedlineSegment {
                        kind: RedlineSegmentKind::Equal,
                        text: (*line).to_string(),
                    }],
                });
                i += 1;
            }
            DiffOp::Delete(_) | DiffOp::Insert(_) => {
                // Collect contiguous delete/insert run to pair modified paragraphs for word-level diffing
                let mut deletes: Vec<&str> = Vec::new();
                let mut inserts: Vec<&str> = Vec::new();
                while i < line_ops.len() {
                    match &line_ops[i] {
                        DiffOp::Delete(s) => {
                            deletes.push(s);
                            i += 1;
                        }
                        DiffOp::Insert(s) => {
                            inserts.push(s);
                            i += 1;
                        }
                        DiffOp::Equal(_) => break,
                    }
                }

                let paired = deletes.len().min(inserts.len());
                for p in 0..paired {
                    let (segs, added, removed) = diff_words(deletes[p], inserts[p]);
                    words_added += added;
                    words_removed += removed;
                    paragraphs.push(RedlineParagraph {
                        changed: true,
                        segments: segs,
                    });
                }

                for del in &deletes[paired..] {
                    words_removed += count_words(del);
                    paragraphs.push(RedlineParagraph {
                        changed: true,
                        segments: vec![RedlineSegment {
                            kind: RedlineSegmentKind::Delete,
                            text: (*del).to_string(),
                        }],
                    });
                }

                for ins in &inserts[paired..] {
                    words_added += count_words(ins);
                    paragraphs.push(RedlineParagraph {
                        changed: true,
                        segments: vec![RedlineSegment {
                            kind: RedlineSegmentKind::Insert,
                            text: (*ins).to_string(),
                        }],
                    });
                }
            }
        }
    }

    let changed_paragraphs = paragraphs.iter().filter(|p| p.changed).count();
    let total_paragraphs = paragraphs.len();

    RedlineDiff {
        words_added,
        words_removed,
        changed_paragraphs,
        total_paragraphs,
        paragraphs,
    }
}

fn split_paragraphs(text: &str) -> Vec<&str> {
    text.lines()
        .map(|l| l.trim_end())
        .filter(|l| !l.trim().is_empty())
        .collect()
}

fn count_words(s: &str) -> usize {
    s.split_whitespace().count()
}

fn tokenize_words(s: &str) -> Vec<&str> {
    let mut tokens = Vec::new();
    let bytes = s.as_bytes();
    let mut start = 0;
    while start < bytes.len() {
        let is_ws = bytes[start].is_ascii_whitespace();
        let mut end = start + 1;
        while end < bytes.len() && bytes[end].is_ascii_whitespace() == is_ws {
            end += 1;
        }
        tokens.push(&s[start..end]);
        start = end;
    }
    tokens
}

fn diff_words(old_line: &str, new_line: &str) -> (Vec<RedlineSegment>, usize, usize) {
    let old_tokens = tokenize_words(old_line);
    let new_tokens = tokenize_words(new_line);

    // Guard against quadratic blowup on extremely long lines
    if old_tokens.len() * new_tokens.len() > 250_000 {
        let mut segs = Vec::new();
        if !old_line.is_empty() {
            segs.push(RedlineSegment {
                kind: RedlineSegmentKind::Delete,
                text: old_line.to_string(),
            });
        }
        if !new_line.is_empty() {
            segs.push(RedlineSegment {
                kind: RedlineSegmentKind::Insert,
                text: new_line.to_string(),
            });
        }
        return (segs, count_words(new_line), count_words(old_line));
    }

    let ops = lcs_diff(&old_tokens, &new_tokens);
    let mut segments: Vec<RedlineSegment> = Vec::new();
    let mut added = 0usize;
    let mut removed = 0usize;

    for op in ops {
        let (kind, tok) = match op {
            DiffOp::Equal(t) => (RedlineSegmentKind::Equal, t),
            DiffOp::Insert(t) => {
                if !t.trim().is_empty() {
                    added += 1;
                }
                (RedlineSegmentKind::Insert, t)
            }
            DiffOp::Delete(t) => {
                if !t.trim().is_empty() {
                    removed += 1;
                }
                (RedlineSegmentKind::Delete, t)
            }
        };

        if let Some(last) = segments.last_mut() {
            if last.kind == kind {
                last.text.push_str(tok);
                continue;
            }
        }
        segments.push(RedlineSegment {
            kind,
            text: tok.to_string(),
        });
    }

    (segments, added, removed)
}

#[derive(Debug, Clone, Copy)]
enum DiffOp<'a> {
    Equal(&'a str),
    Delete(&'a str),
    Insert(&'a str),
}

fn lcs_diff<'a>(a: &[&'a str], b: &[&'a str]) -> Vec<DiffOp<'a>> {
    // Strip common prefix and suffix to shrink the DP table
    let mut prefix = 0;
    while prefix < a.len() && prefix < b.len() && a[prefix] == b[prefix] {
        prefix += 1;
    }

    let mut suffix = 0;
    while suffix < (a.len() - prefix)
        && suffix < (b.len() - prefix)
        && a[a.len() - 1 - suffix] == b[b.len() - 1 - suffix]
    {
        suffix += 1;
    }

    let a_mid = &a[prefix..a.len() - suffix];
    let b_mid = &b[prefix..b.len() - suffix];

    let mut out = Vec::with_capacity(a.len() + b.len());
    for item in &a[..prefix] {
        out.push(DiffOp::Equal(item));
    }

    let m = a_mid.len();
    let n = b_mid.len();

    if m == 0 {
        for item in b_mid {
            out.push(DiffOp::Insert(item));
        }
    } else if n == 0 {
        for item in a_mid {
            out.push(DiffOp::Delete(item));
        }
    } else {
        let cols = n + 1;
        let mut dp = vec![0u32; (m + 1) * cols];
        for i in (0..m).rev() {
            for j in (0..n).rev() {
                if a_mid[i] == b_mid[j] {
                    dp[i * cols + j] = dp[(i + 1) * cols + (j + 1)] + 1;
                } else {
                    let down = dp[(i + 1) * cols + j];
                    let right = dp[i * cols + (j + 1)];
                    dp[i * cols + j] = down.max(right);
                }
            }
        }

        let mut i = 0;
        let mut j = 0;
        while i < m && j < n {
            if a_mid[i] == b_mid[j] {
                out.push(DiffOp::Equal(a_mid[i]));
                i += 1;
                j += 1;
            } else if dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)] {
                out.push(DiffOp::Delete(a_mid[i]));
                i += 1;
            } else {
                out.push(DiffOp::Insert(b_mid[j]));
                j += 1;
            }
        }
        while i < m {
            out.push(DiffOp::Delete(a_mid[i]));
            i += 1;
        }
        while j < n {
            out.push(DiffOp::Insert(b_mid[j]));
            j += 1;
        }
    }

    for item in &a[a.len() - suffix..] {
        out.push(DiffOp::Equal(item));
    }

    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn word_level_redline_detects_edits() {
        let old = "INT. HARBOR - NIGHT\n\nThe fog rolls across the pier.\n";
        let new = "INT. HARBOR - DAWN\n\nThe cold fog rolls across the wooden pier.\n";
        let diff = diff_text_redline(old, new);
        assert_eq!(diff.changed_paragraphs, 2);
        assert_eq!(diff.words_added, 3); // DAWN, cold, wooden
        assert_eq!(diff.words_removed, 1); // NIGHT
    }

    #[test]
    fn identical_text_has_zero_changes() {
        let text = "# Chapter 1\n\nNothing changed here.";
        let diff = diff_text_redline(text, text);
        assert_eq!(diff.changed_paragraphs, 0);
        assert_eq!(diff.words_added, 0);
        assert_eq!(diff.words_removed, 0);
    }
}
