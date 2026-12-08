import { InlineRun, ScreenplayDoc } from "../../types/luminis";

// ================= FDX XML GENERATOR =================

export function xmlEsc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function runsToFdxText(runs: InlineRun[], upper = false): string {
  let out = "";
  for (const r of runs) {
    if (r.kind === "note") {
      out += `      <ScriptNote><Paragraph><Text>${xmlEsc(r.text)}</Text></Paragraph></ScriptNote>\n`;
      continue;
    }
    if (!r.text) continue;
    const styles: string[] = [];
    if (r.bold) styles.push("Bold");
    if (r.italic) styles.push("Italic");
    if (r.underline) styles.push("Underline");
    const attr = styles.length ? ` Style="${styles.join("+")}"` : "";
    const txt = upper ? r.text.toUpperCase() : r.text;
    out += `      <Text${attr}>${xmlEsc(txt)}</Text>\n`;
  }
  return out || "      <Text></Text>\n";
}

export function generateFdxXml(doc: ScreenplayDoc): string {
  const out: string[] = [
    '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>',
    '<FinalDraft DocumentType="Script" Template="No" Version="5">',
    "  <Content>",
  ];
  for (const b of doc.blocks) {
    if (b.type === "section" || b.type === "synopsis" || b.type === "boneyard") continue;
    if (b.type === "page_break") {
      out.push('    <Paragraph StartsNewPage="Yes" Type="Action"><Text></Text></Paragraph>');
    } else if (b.type === "scene_heading") {
      const numAttr = b.scene_number ? ` Number="${xmlEsc(b.scene_number)}"` : "";
      out.push(`    <Paragraph Type="Scene Heading"${numAttr}>`);
      if (numAttr) out.push(`      <SceneProperties${numAttr}/>`);
      out.push(runsToFdxText(b.runs, true).trimEnd());
      out.push("    </Paragraph>");
    } else if (b.type === "character") {
      const label = b.extension
        ? `${b.name.toUpperCase()} (${b.extension.toUpperCase()})`
        : b.name.toUpperCase();
      out.push('    <Paragraph Type="Character">');
      out.push(`      <Text>${xmlEsc(label)}</Text>`);
      out.push("    </Paragraph>");
    } else if (b.type === "dual_dialogue") {
      out.push("    <Paragraph><DualDialogue>");
      for (const col of [b.left, b.right]) {
        for (const cb of col) {
          if (cb.type === "character") {
            const label = cb.extension
              ? `${cb.name.toUpperCase()} (${cb.extension.toUpperCase()})`
              : cb.name.toUpperCase();
            out.push(`      <Paragraph Type="Character"><Text>${xmlEsc(label)}</Text></Paragraph>`);
          } else {
            const ptype = cb.type === "parenthetical" ? "Parenthetical" : "Dialogue";
            out.push(`      <Paragraph Type="${ptype}">${runsToFdxText(cb.runs).trim()}</Paragraph>`);
          }
        }
      }
      out.push("    </DualDialogue></Paragraph>");
    } else {
      const map: Record<string, string> = {
        action: "Action",
        parenthetical: "Parenthetical",
        dialogue: "Dialogue",
        transition: "Transition",
        centered: "Action",
        lyric: "Lyrics",
      };
      const align = b.type === "centered" ? ' Alignment="Center"' : "";
      out.push(`    <Paragraph${align} Type="${map[b.type] || "Action"}">`);
      out.push(runsToFdxText(b.runs, b.type === "transition").trimEnd());
      out.push("    </Paragraph>");
    }
  }
  out.push("  </Content>", "</FinalDraft>");
  return out.join("\n");
}
