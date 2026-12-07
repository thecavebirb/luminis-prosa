import { Plugin, PluginKey } from "prosemirror-state";

const enterGuardKey = new PluginKey("luminis-enter-guard");

/**
 * Prevents Chromium/WebView2/automated key synthesis from firing a stray native
 * `beforeinput` (`insertParagraph` / `insertLineBreak`) right after ProseMirror
 * has already handled an `Enter` keydown event.
 */
export function createEnterGuardPlugin(): Plugin {
  let lastEnterDownAt = 0;

  return new Plugin({
    key: enterGuardKey,
    props: {
      handleDOMEvents: {
        keydown(_view, event) {
          if (event.key === "Enter" && !event.isComposing && event.keyCode !== 229) {
            lastEnterDownAt = Date.now();
          }
          return false;
        },
        beforeinput(_view, event) {
          const ie = event as InputEvent;
          if (
            (ie.inputType === "insertParagraph" || ie.inputType === "insertLineBreak") &&
            Date.now() - lastEnterDownAt < 100
          ) {
            event.preventDefault();
            return true;
          }
          return false;
        },
      },
    },
  });
}
