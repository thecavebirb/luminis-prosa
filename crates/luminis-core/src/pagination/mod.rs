pub mod novel;
pub mod panel;
pub mod screenplay;

pub use novel::{paginate_novel, NovelLine, NovelLineKind, NovelPage, PaginatedNovel};
pub use panel::{
    count_panel_stats, paginate_panel_script, panel_title_header_string, paper_dimensions_pt,
    wrap_courier_text, PaginatedPanelScript, PanelPageCmd, PanelScriptStats, PANEL_BODY_SIZE,
    PANEL_MARGIN_L, PANEL_MARGIN_R,
};
pub use screenplay::{
    max_lines_for_paper, paginate_screenplay, paginate_screenplay_with_options, BlockPageSpan,
    DualRow, PageRow, PaginatedScreenplay, ScreenplayElementKind, ScreenplayLine, ScreenplayPage,
    StyledSpan,
};

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fountain::parse_fountain;
    use crate::markdown::parse_novel_markdown;
    use crate::model::{NovelLayout, PaperSize};

    #[test]
    fn screenplay_pagination_splits_long_dialogue_with_more_and_contd() {
        let mut src = String::from("INT. BRIEFING ROOM - DAY #1#\n\nCOMMANDER\n");
        for i in 0..80 {
            src.push_str(&format!(
                "Sentence number {} explains the orbital docking procedure in full technical detail. ",
                i + 1
            ));
        }
        src.push('\n');

        let doc = parse_fountain(&src);
        let paginated = paginate_screenplay(&doc, PaperSize::UsLetter, true);
        assert!(paginated.total_pages >= 2);

        let has_more = paginated.pages[0].rows.iter().any(|r| {
            matches!(
                r,
                PageRow::Single { line } if line.kind == ScreenplayElementKind::More
            )
        });
        let has_contd = paginated.pages[1].rows.iter().any(|r| {
            matches!(
                r,
                PageRow::Single { line } if line.kind == ScreenplayElementKind::ContdCharacter
            )
        });
        assert!(has_more, "Expected (MORE) at bottom of page 1");
        assert!(has_contd, "Expected CHARACTER (CONT'D) at top of page 2");
    }

    #[test]
    fn novel_pagination_handles_book_and_shunn() {
        let src = "# Chapter 1\n\nFirst paragraph.\n\nSecond paragraph with **bold** and *italic* words.\n\n# Chapter 2\n\nThird paragraph.\n";
        let doc = parse_novel_markdown(src);
        let book = paginate_novel(&doc, NovelLayout::Book);
        let shunn = paginate_novel(&doc, NovelLayout::Shunn);
        assert_eq!(book.total_pages, 2);
        assert_eq!(shunn.total_pages, 2);
    }
}
