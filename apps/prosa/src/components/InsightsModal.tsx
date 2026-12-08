import { BarChart3, X } from "lucide-react";
import { DocumentKind, NovelReports, ScreenplayReports } from "../types/luminis";

interface InsightsModalProps {
  open: boolean;
  kind: DocumentKind;
  title: string;
  screenplayReports: ScreenplayReports | null;
  novelReports: NovelReports | null;
  onClose: () => void;
  onJumpToBlock: (blockId: string) => void;
  onIsolateCharacter: (name: string) => void;
}

export function InsightsModal({
  open,
  kind,
  title,
  screenplayReports,
  novelReports,
  onClose,
  onJumpToBlock,
  onIsolateCharacter,
}: InsightsModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal-card insights-modal"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Manuscript Insights"
      >
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <BarChart3 size={15} style={{ color: "var(--accent)" }} />
            <span style={{ fontWeight: 600, fontSize: 14 }}>Manuscript Insights — {title}</span>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close insights">
            <X size={15} />
          </button>
        </div>

        <div className="insights-body">
          {kind === "screenplay" && screenplayReports && (
            <>
              <div className="kpi-strip">
                <div className="kpi-cell">
                  <span className="kpi-label">Pages</span>
                  <strong className="kpi-val">{screenplayReports.total_pages}</strong>
                </div>
                <div className="kpi-cell">
                  <span className="kpi-label">Scenes</span>
                  <strong className="kpi-val">{screenplayReports.scene_count}</strong>
                </div>
                <div className="kpi-cell">
                  <span className="kpi-label">Words</span>
                  <strong className="kpi-val">{screenplayReports.total_words.toLocaleString()}</strong>
                </div>
                <div className="kpi-cell">
                  <span className="kpi-label">Dialogue Share</span>
                  <strong className="kpi-val">{screenplayReports.dialogue_ratio_pct}%</strong>
                </div>
              </div>

              {screenplayReports.cards.length > 0 && (
                <div className="insights-section">
                  <div className="settings-title">Scene Pacing · click any bar to jump</div>
                  <div className="pacing-strip" style={{ height: 56 }}>
                    {(() => {
                      const maxW = Math.max(1, ...screenplayReports.cards.map((c) => c.word_count));
                      return screenplayReports.cards.map((c) => (
                        <button
                          key={c.block_id}
                          className="pacing-bar"
                          style={{ height: `${Math.max(14, Math.round((c.word_count / maxW) * 100))}%` }}
                          onClick={() => {
                            onJumpToBlock(c.block_id);
                            onClose();
                          }}
                          title={`${c.heading} (${c.word_count} words)`}
                        />
                      ));
                    })()}
                  </div>
                </div>
              )}

              <div className="insights-two-col">
                <div className="insights-section">
                  <div className="settings-title">Characters · click for dialogue pass</div>
                  <table className="stat-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Lines</th>
                        <th>Words</th>
                        <th>Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {screenplayReports.characters.map((c) => (
                        <tr
                          key={c.name}
                          style={{ cursor: "pointer" }}
                          onClick={() => {
                            onClose();
                            onIsolateCharacter(c.name);
                          }}
                        >
                          <td style={{ color: "var(--accent)", fontWeight: 550 }}>{c.name}</td>
                          <td className="num-cell">{c.dialogue_blocks}</td>
                          <td className="num-cell">{c.word_count}</td>
                          <td className="num-cell">{c.percentage}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="insights-section">
                  <div className="settings-title">Locations &amp; Time of Day</div>
                  <table className="stat-table">
                    <thead>
                      <tr>
                        <th>Location</th>
                        <th>Scenes</th>
                        <th>I/E</th>
                      </tr>
                    </thead>
                    <tbody>
                      {screenplayReports.locations.map((l) => (
                        <tr key={l.location}>
                          <td>{l.location}</td>
                          <td className="num-cell">{l.scene_count}</td>
                          <td className="num-cell">
                            {l.int_count}/{l.ext_count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                    {screenplayReports.day_night.map((d) => (
                      <span key={d.label} className="element-pill">
                        {d.label}: {d.count}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="insights-section">
                <div className="settings-title">
                  Prose Echoes ({screenplayReports.echoes.length}) · repeated words within 45 words
                </div>
                {screenplayReports.echoes.length === 0 ? (
                  <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    No close word repetitions detected.
                  </div>
                ) : (
                  <div className="echo-grid">
                    {screenplayReports.echoes.slice(0, 16).map((e, i) => (
                      <button
                        key={`${e.block_id}-${i}`}
                        className="echo-row"
                        onClick={() => {
                          onJumpToBlock(e.block_id);
                          onClose();
                        }}
                      >
                        <strong>{e.word}</strong>
                        <span className="num-cell">{e.distance_words}w apart</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {kind === "novel" && novelReports && (
            <>
              <div className="kpi-strip">
                <div className="kpi-cell">
                  <span className="kpi-label">Words</span>
                  <strong className="kpi-val">{novelReports.total_words.toLocaleString()}</strong>
                </div>
                <div className="kpi-cell">
                  <span className="kpi-label">Reading Time</span>
                  <strong className="kpi-val">~{novelReports.est_reading_minutes} min</strong>
                </div>
                <div className="kpi-cell">
                  <span className="kpi-label">Chapters</span>
                  <strong className="kpi-val">{novelReports.chapter_count}</strong>
                </div>
                <div className="kpi-cell">
                  <span className="kpi-label">Goal Progress</span>
                  <strong className="kpi-val">
                    {novelReports.target_progress_pct != null ? `${novelReports.target_progress_pct}%` : "—"}
                  </strong>
                </div>
              </div>

              <div className="insights-two-col">
                <div className="insights-section">
                  <div className="settings-title">Chapter &amp; Scene Breakdown</div>
                  <table className="stat-table">
                    <thead>
                      <tr>
                        <th>Section</th>
                        <th style={{ textAlign: "right" }}>Words</th>
                      </tr>
                    </thead>
                    <tbody>
                      {novelReports.outline.map((item) => (
                        <tr
                          key={item.block_id}
                          style={{ cursor: "pointer" }}
                          onClick={() => {
                            onJumpToBlock(item.block_id);
                            onClose();
                          }}
                        >
                          <td style={{ paddingLeft: item.kind === "scene" ? 16 : 4 }}>
                            {item.title}
                          </td>
                          <td className="num-cell" style={{ textAlign: "right" }}>
                            {item.word_count.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="insights-section">
                  <div className="settings-title">
                    Prose Echoes ({novelReports.echoes.length}) · repeated words within 45 words
                  </div>
                  {novelReports.echoes.length === 0 ? (
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      No close word repetitions detected.
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                      {novelReports.echoes.slice(0, 16).map((e, i) => (
                        <button
                          key={`${e.block_id}-${i}`}
                          className="echo-row"
                          onClick={() => {
                            onJumpToBlock(e.block_id);
                            onClose();
                          }}
                        >
                          <strong>{e.word}</strong>
                          <span className="num-cell">{e.distance_words}w apart</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
