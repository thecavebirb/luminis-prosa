import { NovelDoc, ScreenplayDoc } from "../types/luminis";

export const SAMPLE_SCREENPLAY_DOC: ScreenplayDoc = {
  title_page: [
    { key: "Title", values: ["THE LIGHTHOUSE KEEPER"] },
    { key: "Credit", values: ["Written by"] },
    { key: "Author", values: ["Elena Vance"] },
    { key: "Contact", values: ["elena@vance-studio.example"] },
    { key: "Draft date", values: ["December 2026"] },
  ],
  blocks: [
    { type: "section", id: "sb-1", depth: 1, text: "Act I — The Storm" },
    {
      type: "synopsis",
      id: "sb-2",
      text: "Mara holds the lantern rotation alone while the outer breakwater fails.",
    },
    {
      type: "scene_heading",
      id: "sb-3",
      runs: [{ kind: "text", text: "INT. LANTERN ROOM - NIGHT" }],
      scene_number: "1",
    },
    {
      type: "action",
      id: "sb-4",
      runs: [
        {
          kind: "text",
          text: "Gale-force wind rattles the curved Fresnel glass. ",
        },
        { kind: "text", text: "MARA", bold: true },
        {
          kind: "text",
          text: " (40s, oilskin slick with salt) cranks the brass clockwork by hand. ",
        },
        { kind: "note", text: "Verify 1920s clockwork weight drop speed" },
      ],
    },
    {
      type: "character",
      id: "sb-5",
      name: "MARA",
      extension: null,
    },
    {
      type: "parenthetical",
      id: "sb-6",
      runs: [{ kind: "text", text: "(under her breath)" }],
    },
    {
      type: "dialogue",
      id: "sb-7",
      runs: [
        {
          kind: "text",
          text: "Sixteen seconds between flashes. Don't slip a tooth now.",
        },
      ],
    },
    {
      type: "action",
      id: "sb-8",
      runs: [
        {
          kind: "text",
          text: "Down below, the harbor bell rings twice — muffled by surf.",
        },
      ],
    },
    {
      type: "character",
      id: "sb-9",
      name: "MARA",
      extension: null,
    },
    {
      type: "dialogue",
      id: "sb-10",
      runs: [
        {
          kind: "text",
          text: "Who's crazy enough to cross the bar tonight?",
        },
      ],
    },
    {
      type: "transition",
      id: "sb-11",
      runs: [{ kind: "text", text: "CUT TO:" }],
    },
    {
      type: "synopsis",
      id: "sb-12",
      text: "Captain Reed fights the helm as the lighthouse beam sweeps the rocks.",
    },
    {
      type: "scene_heading",
      id: "sb-13",
      runs: [{ kind: "text", text: "EXT. HARBOR BREAKWATER - NIGHT" }],
      scene_number: "2",
    },
    {
      type: "action",
      id: "sb-14",
      runs: [
        {
          kind: "text",
          text: "Whitewater explodes over the granite wall. A wooden trawler pitches sideways.",
        },
      ],
    },
    {
      type: "dual_dialogue",
      id: "sb-15",
      left: [
        {
          type: "character",
          id: "sb-15-l1",
          name: "CAPTAIN REED",
          extension: null,
        },
        {
          type: "dialogue",
          id: "sb-15-l2",
          runs: [{ kind: "text", text: "Hard to port! Give me everything!" }],
        },
      ],
      right: [
        {
          type: "character",
          id: "sb-15-r1",
          name: "MARA",
          extension: "V.O.",
        },
        {
          type: "parenthetical",
          id: "sb-15-r2",
          runs: [{ kind: "text", text: "(on radio)" }],
        },
        {
          type: "dialogue",
          id: "sb-15-r3",
          runs: [{ kind: "text", text: "Follow the double flash! Keep north!" }],
        },
      ],
    },
    {
      type: "scene_heading",
      id: "sb-16",
      runs: [{ kind: "text", text: "INT. RADIO SHACK - CONTINUOUS" }],
      scene_number: "3",
    },
    {
      type: "action",
      id: "sb-17",
      runs: [
        {
          kind: "text",
          text: "Static cracks across the Bakelite speaker. Mara leans over the frequency dial, waiting for an answer.",
        },
      ],
    },
    {
      type: "centered",
      id: "sb-18",
      runs: [{ kind: "text", text: "END OF TEASER" }],
    },
  ],
};

export const SAMPLE_NOVEL_DOC: NovelDoc = {
  metadata: {
    title: "Glass Harbor",
    subtitle: "A Novel of the Outer Sound",
    author: "Clara Lin",
    surname: "LIN",
    draft_date: "2026-12-06",
    target_words: 80000,
    extra: [],
  },
  blocks: [
    {
      type: "chapter_heading",
      id: "nb-1",
      text: "Chapter 1: Low Tide",
      synopsis: "Mara discovers the drowned brass compass in the mudflats.",
    },
    {
      type: "paragraph",
      id: "nb-2",
      runs: [
        {
          kind: "text",
          text: "At five in the morning the harbor smelled of salt, diesel, and cold iron. ",
        },
        {
          kind: "note",
          text: "Check tide table for November spring tide",
        },
        {
          kind: "text",
          text: " Mara walked the timber causeway with her boots unlaced, listening to the gulls argue over the exposed pilings.",
        },
      ],
    },
    {
      type: "paragraph",
      id: "nb-3",
      runs: [
        {
          kind: "text",
          text: "The fog had settled into the ribs of the old cannery, turning every broken window into a square of pale slate. Beneath the third mooring ring, something brass caught the first gray light.",
        },
      ],
    },
    {
      type: "block_quote",
      id: "nb-4",
      runs: [
        {
          kind: "text",
          text: "\"Never trust a quiet tide,\" her father had written in the margin of the almanac. \"What the water hides at noon, it returns at dawn.\"",
        },
      ],
    },
    { type: "scene_break", id: "nb-5" },
    {
      type: "scene_heading",
      id: "nb-6",
      text: "The Boathouse",
      synopsis: "Julian arrives ahead of the gale with the harbor master's ledger.",
    },
    {
      type: "paragraph",
      id: "nb-7",
      runs: [
        {
          kind: "text",
          text: "She pushed open the ",
        },
        { kind: "text", text: "heavy", bold: true },
        { kind: "text", text: " " },
        { kind: "text", text: "oak", italic: true },
        {
          kind: "text",
          text: " door and stepped onto the wet planks. Julian was already seated by the stove, drying two envelopes near the grate.",
        },
      ],
    },
    {
      type: "chapter_heading",
      id: "nb-8",
      text: "Chapter 2: The Ledger",
      synopsis: "They decode the missing ferry manifest before the storm hits.",
    },
    {
      type: "paragraph",
      id: "nb-9",
      runs: [
        {
          kind: "text",
          text: "On the oilcloth table between them lay three pages torn from the November manifest, the ink feathered by seawater.",
        },
      ],
    },
  ],
};
