pub mod parser;
pub mod serializer;

pub use parser::parse_fountain;
pub use serializer::serialize_fountain;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{InlineRun, ScreenplayBlock};

    #[test]
    fn parses_title_page_and_screenplay_elements() {
        let src = r#"Title: THE LIGHTHOUSE KEEPER
Credit: Written by
Author: Elena Vance
Draft date: 2026-12-06

# Act I

= Establishing the storm on the peninsula.

INT. LIGHTHOUSE LANTERN ROOM - NIGHT #1A#

Rain lashes the curved glass. **MARA** (40s) adjusts the brass lens. [[Check Fresnel lens specs]]

MARA (V.O.)
(quietly)
Sixteen seconds between flashes.

> CUT TO:

EXT. ROCKY SHORE - NIGHT #2#

@McAllister
I see the beam!

MARA ^
(overlapping)
Hold the line!

> THE END <
"#;
        let doc = parse_fountain(src);
        assert_eq!(doc.title_page.len(), 4);
        assert_eq!(doc.title_page[0].key, "Title");
        assert_eq!(doc.title_page[0].values, vec!["THE LIGHTHOUSE KEEPER"]);

        assert!(matches!(
            doc.blocks[0],
            ScreenplayBlock::Section { depth: 1, .. }
        ));
        assert!(matches!(doc.blocks[1], ScreenplayBlock::Synopsis { .. }));
        match &doc.blocks[2] {
            ScreenplayBlock::SceneHeading { scene_number, .. } => {
                assert_eq!(scene_number.as_deref(), Some("1A"));
            }
            other => panic!("expected SceneHeading, got {:?}", other),
        }
        // Action has inline note
        match &doc.blocks[3] {
            ScreenplayBlock::Action { runs, .. } => {
                assert!(runs
                    .iter()
                    .any(|r| matches!(r, InlineRun::Note { text } if text.contains("Fresnel"))));
            }
            other => panic!("expected Action, got {:?}", other),
        }
        // Dual dialogue paired McAllister + Mara
        assert!(doc
            .blocks
            .iter()
            .any(|b| matches!(b, ScreenplayBlock::DualDialogue { .. })));
        assert!(doc
            .blocks
            .iter()
            .any(|b| matches!(b, ScreenplayBlock::Centered { .. })));
    }

    #[test]
    fn round_trip_fountain_preserves_structure() {
        let src = "Title: TEST SCRIPT\nAuthor: A. Writer\n\nINT. CAFE - DAY #1#\n\nSunlight pours through the window.\n\nALEX (CONT'D)\n(smiling)\nCoffee?\n\nCUT TO:\n\nEXT. STREET - NIGHT #2#\n\nRain falls.\n";
        let doc1 = parse_fountain(src);
        let serialized = serialize_fountain(&doc1);
        let doc2 = parse_fountain(&serialized);

        assert_eq!(doc1.title_page, doc2.title_page);
        assert_eq!(doc1.blocks.len(), doc2.blocks.len());
    }
}
