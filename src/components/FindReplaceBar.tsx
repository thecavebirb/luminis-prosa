import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";

interface FindReplaceBarProps {
  open: boolean;
  matchCount: number;
  activeMatchIndex: number;
  onSearch: (query: string, caseSensitive: boolean) => void;
  onStep: (delta: number) => void;
  onReplaceOne: (replacement: string) => void;
  onReplaceAll: (replacement: string) => void;
  onClose: () => void;
}

export function FindReplaceBar({
  open,
  matchCount,
  activeMatchIndex,
  onSearch,
  onStep,
  onReplaceOne,
  onReplaceAll,
  onClose,
}: FindReplaceBarProps) {
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      onSearch("", false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div className="find-bar" role="dialog" aria-label="Find and Replace">
      <input
        ref={inputRef}
        placeholder="Find..."
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          onSearch(e.target.value, caseSensitive);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") onStep(e.shiftKey ? -1 : 1);
          if (e.key === "Escape") onClose();
        }}
      />
      <input
        placeholder="Replace..."
        value={replacement}
        onChange={(e) => setReplacement(e.target.value)}
      />
      <button
        className={`icon-btn ${caseSensitive ? "active" : ""}`}
        onClick={() => {
          const next = !caseSensitive;
          setCaseSensitive(next);
          onSearch(query, next);
        }}
        title="Match Case"
      >
        Aa
      </button>
      <span className="kbd-hint" style={{ minWidth: 44, textAlign: "center" }}>
        {matchCount > 0 ? `${activeMatchIndex + 1}/${matchCount}` : "0"}
      </span>
      <button className="icon-btn" onClick={() => onStep(-1)} title="Previous Match">
        <ChevronUp size={14} />
      </button>
      <button className="icon-btn" onClick={() => onStep(1)} title="Next Match">
        <ChevronDown size={14} />
      </button>
      <button className="tool-btn" onClick={() => onReplaceOne(replacement)}>
        Replace
      </button>
      <button className="tool-btn" onClick={() => onReplaceAll(replacement)}>
        All
      </button>
      <button className="icon-btn" onClick={onClose} title="Close">
        <X size={14} />
      </button>
    </div>
  );
}
