pub mod parser;
pub mod serializer;

pub use parser::parse_novel_markdown;
pub use serializer::serialize_novel_markdown;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{InlineRun, NovelBlock};

    #[test]
    fn round_trip_novel_markdown_preserves_metadata_synopses_and_notes() {
        let src = r#"---
title: "Glass Harbor: A Novel"
author: Clara Lin
surname: LIN
target_words: 80000
---

# Chapter 1: Low Tide
<!-- synopsis: Mara finds the drowned compass at dawn. -->

The harbor smelled of salt and cold iron. <!-- note: Expand sensory opening -->

> "Keep the lantern lit," her father used to say.

***

## The Boathouse
<!-- synopsis: Confrontation with Julian. -->

She pushed open the **heavy** *oak* door.
"#;
        let doc1 = parse_novel_markdown(src);
        assert_eq!(doc1.metadata.title, "Glass Harbor: A Novel");
        assert_eq!(doc1.metadata.target_words, Some(80000));
        assert!(matches!(
            &doc1.blocks[0],
            NovelBlock::ChapterHeading { synopsis: Some(s), .. } if s.contains("compass")
        ));
        assert!(matches!(
            &doc1.blocks[1],
            NovelBlock::Paragraph { runs, .. } if runs.iter().any(|r| matches!(r, InlineRun::Note { .. }))
        ));

        let ser = serialize_novel_markdown(&doc1);
        let doc2 = parse_novel_markdown(&ser);
        assert_eq!(doc1.metadata, doc2.metadata);
        assert_eq!(doc1.blocks.len(), doc2.blocks.len());
    }
}
