import { Plugin, PluginKey } from "prosemirror-state";

const enterGuardKey = new PluginKey("luminis-enter-guard");

/**
 * Prevents Chromium/WebView2/automated key synthesis from firing a stray native
 * `beforeinput` (`insertParagraph` / `insertLineBreak`) in the same event turn
 * after ProseMirror has already handled an `Enter` keydown event.
 */
export function createEnterGuardPlugin(): Plugin {
  let enterPendingInTurn = false;

  return new Plugin({
    key: enterGuardKey,
    props: {
      handleDOMEvents: {
        keydown(_view, event) {
          if (event.key === "Enter" && !event.isComposing && event.keyCode !== 229) {
            enterPendingInTurn = true;
            queueMicrotask(() => {
              enterPendingInTurn = false;
            });
          }
          return false;
        },
        beforeinput(_view, event) {
          const ie = event as InputEvent;
          if (
            enterPendingInTurn &&
            (ie.inputType === "insertParagraph" || ie.inputType === "insertLineBreak")
          ) {
            enterPendingInTurn = false;
            event.preventDefault();
            return true;
          }
          return false;
        },
      },
    },
  });
}
