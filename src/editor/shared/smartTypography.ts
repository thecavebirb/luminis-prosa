import { InputRule, inputRules } from "prosemirror-inputrules";
import { Plugin } from "prosemirror-state";

/**
 * Smart typography rules for writers:
 * - `--` -> em-dash `—`
 * - `...` -> ellipsis `…`
 * - Smart curly double & single quotes (optional; enabled for novels)
 */
export function createSmartTypographyPlugin(enableCurlyQuotes: boolean): Plugin {
  const rules: InputRule[] = [
    new InputRule(/--$/, "—"),
    new InputRule(/\.\.\.$/, "…"),
  ];

  if (enableCurlyQuotes) {
    rules.push(
      new InputRule(/(?:^|[\s(\[{—])"$/, (state, match, start, end) => {
        const prefix = match[0].slice(0, -1);
        return state.tr.insertText(`${prefix}\u201C`, start, end);
      }),
      new InputRule(/"$/, "\u201D"),
      new InputRule(/(?:^|[\s(\[{—])'$/, (state, match, start, end) => {
        const prefix = match[0].slice(0, -1);
        return state.tr.insertText(`${prefix}\u2018`, start, end);
      }),
      new InputRule(/'$/, "\u2019")
    );
  }

  return inputRules({ rules });
}
