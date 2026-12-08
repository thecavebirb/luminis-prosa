import { X } from "lucide-react";
import { boardActions, useBoardStore } from "../store/useBoardStore";

interface OnionSkinPopoverProps {
  onClose: () => void;
}

export function OnionSkinPopover({ onClose }: OnionSkinPopoverProps) {
  const onion = useBoardStore((s) => s.onionSkin);

  return (
    <div
      className="floating-popover onion-popover"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="popover-header">
        <span>Onion Skin Settings</span>
        <button type="button" className="icon-btn" onClick={onClose}>
          <X size={13} />
        </button>
      </div>

      <div className="popover-body">
        <label className="pop-check-row">
          <input
            type="checkbox"
            checked={onion.enabled}
            onChange={() => boardActions.toggleOnionSkin()}
          />
          <span>Enable Onion Skin</span>
        </label>

        <div className="pop-row-grid">
          <div className="pop-field">
            <span className="field-label">Previous Panels</span>
            <div className="mini-stepper">
              <button
                type="button"
                onClick={() =>
                  boardActions.updateOnionSkin({
                    prevCount: Math.max(0, onion.prevCount - 1),
                  })
                }
              >
                -
              </button>
              <span>{onion.prevCount}</span>
              <button
                type="button"
                onClick={() =>
                  boardActions.updateOnionSkin({
                    prevCount: Math.min(5, onion.prevCount + 1),
                  })
                }
              >
                +
              </button>
            </div>
          </div>

          <div className="pop-field">
            <span className="field-label">Next Panels</span>
            <div className="mini-stepper">
              <button
                type="button"
                onClick={() =>
                  boardActions.updateOnionSkin({
                    nextCount: Math.max(0, onion.nextCount - 1),
                  })
                }
              >
                -
              </button>
              <span>{onion.nextCount}</span>
              <button
                type="button"
                onClick={() =>
                  boardActions.updateOnionSkin({
                    nextCount: Math.min(5, onion.nextCount + 1),
                  })
                }
              >
                +
              </button>
            </div>
          </div>
        </div>

        <div className="pop-field">
          <div className="pop-label-row">
            <span className="field-label">Base Opacity</span>
            <span className="field-val">{Math.round(onion.opacity * 100)}%</span>
          </div>
          <input
            type="range"
            min={5}
            max={85}
            value={Math.round(onion.opacity * 100)}
            onChange={(e) =>
              boardActions.updateOnionSkin({
                opacity: Number(e.target.value) / 100,
              })
            }
          />
        </div>

        <div className="pop-field">
          <span className="field-label">Color Mode</span>
          <div className="seg-control">
            <button
              type="button"
              className={onion.mode === "tint" ? "is-active" : ""}
              onClick={() => boardActions.updateOnionSkin({ mode: "tint" })}
            >
              Tint Wash
            </button>
            <button
              type="button"
              className={onion.mode === "original" ? "is-active" : ""}
              onClick={() => boardActions.updateOnionSkin({ mode: "original" })}
            >
              Original
            </button>
          </div>
        </div>

        {onion.mode === "tint" && (
          <div className="pop-row-grid">
            <label className="pop-color-field">
              <span className="field-label">Prev Tint</span>
              <input
                type="color"
                value={onion.prevColor}
                onChange={(e) =>
                  boardActions.updateOnionSkin({ prevColor: e.target.value })
                }
              />
            </label>
            <label className="pop-color-field">
              <span className="field-label">Next Tint</span>
              <input
                type="color"
                value={onion.nextColor}
                onChange={(e) =>
                  boardActions.updateOnionSkin({ nextColor: e.target.value })
                }
              />
            </label>
          </div>
        )}

        <label className="pop-check-row">
          <input
            type="checkbox"
            checked={onion.falloff}
            onChange={(e) =>
              boardActions.updateOnionSkin({ falloff: e.target.checked })
            }
          />
          <span>Opacity falloff on distant panels</span>
        </label>

        <label className="pop-check-row">
          <input
            type="checkbox"
            checked={onion.drawInFront}
            onChange={(e) =>
              boardActions.updateOnionSkin({ drawInFront: e.target.checked })
            }
          />
          <span>Draw onion skin in front of active</span>
        </label>
      </div>
    </div>
  );
}
