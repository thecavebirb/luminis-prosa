import { createPortal } from "react-dom";
import {
  AutocompletePopupState,
  AutocompleteSuggestion,
} from "../editor/screenplay/autocompletePlugin";

interface Props {
  state: AutocompletePopupState;
  onPick: (item: AutocompleteSuggestion) => void;
}

export function AutocompletePopup({ state, onPick }: Props) {
  if (!state.open || state.items.length === 0) return null;

  const style: React.CSSProperties = {
    left: Math.min(state.coords.left, window.innerWidth - 260),
    top: Math.min(state.coords.bottom + 4, window.innerHeight - 230),
  };

  return createPortal(
    <div className="ac-popover" style={style} role="listbox">
      {state.items.map((item, idx) => (
        <div
          key={`${item.kind}-${item.label}`}
          className={`ac-item ${idx === state.selectedIndex ? "active" : ""}`}
          onMouseDown={(e) => {
            e.preventDefault();
            onPick(item);
          }}
        >
          <span>{item.label}</span>
          <span className="ac-kind">{item.kind}</span>
        </div>
      ))}
    </div>,
    document.body
  );
}
