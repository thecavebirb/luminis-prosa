use serde::{Deserialize, Serialize};

/// Root project document saved as `.lboard.json` alongside local drawing/audio assets.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BoardProject {
    pub schema_version: u32,
    pub id: String,
    pub title: String,
    pub fps: f64,
    pub resolution: Resolution,
    pub scenes: Vec<Scene>,
    pub audio_tracks: Vec<AudioTrack>,
    pub markers: Vec<TimelineMarker>,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct Resolution {
    pub width: u32,
    pub height: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Scene {
    pub id: String,
    pub number: String,
    pub heading: String,
    pub panels: Vec<Panel>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Panel {
    pub id: String,
    pub name: String,
    /// Duration in frames at the project's `fps`.
    pub duration_frames: u32,
    pub dialogue: String,
    pub action_notes: String,
    pub camera_notes: String,
    pub layers: Vec<DrawingLayer>,
    pub camera_keyframes: Vec<CameraKeyframe>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DrawingLayer {
    pub id: String,
    pub name: String,
    pub visible: bool,
    pub locked: bool,
    pub opacity: f32,
    /// Relative path to the raster/vector layer asset inside the project folder.
    pub asset_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CameraKeyframe {
    /// Offset in frames from the start of the panel.
    pub frame: u32,
    pub x: f64,
    pub y: f64,
    pub zoom: f64,
    pub rotation_deg: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioTrack {
    pub id: String,
    pub name: String,
    pub muted: bool,
    pub solo: bool,
    pub locked: bool,
    pub volume: f32,
    pub clips: Vec<AudioClip>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioClip {
    pub id: String,
    pub name: String,
    pub asset_path: String,
    /// Start position on the master timeline in frames.
    pub start_frame: u32,
    /// Clip length on the timeline in frames.
    pub duration_frames: u32,
    /// Trim offset into the source audio file in frames.
    pub source_in_frame: u32,
    pub gain: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelineMarker {
    pub id: String,
    pub frame: u32,
    pub label: String,
    pub color: String,
}

impl Default for BoardProject {
    fn default() -> Self {
        Self {
            schema_version: 1,
            id: uuid::Uuid::new_v4().to_string(),
            title: "Untitled Board".to_string(),
            fps: 24.0,
            resolution: Resolution {
                width: 1920,
                height: 1080,
            },
            scenes: vec![Scene {
                id: uuid::Uuid::new_v4().to_string(),
                number: "1".to_string(),
                heading: "INT. STUDIO - DAY".to_string(),
                panels: vec![Panel {
                    id: uuid::Uuid::new_v4().to_string(),
                    name: "01".to_string(),
                    duration_frames: 48,
                    dialogue: String::new(),
                    action_notes: String::new(),
                    camera_notes: String::new(),
                    layers: vec![
                        DrawingLayer {
                            id: uuid::Uuid::new_v4().to_string(),
                            name: "BG".to_string(),
                            visible: true,
                            locked: false,
                            opacity: 1.0,
                            asset_path: None,
                        },
                        DrawingLayer {
                            id: uuid::Uuid::new_v4().to_string(),
                            name: "Sketch".to_string(),
                            visible: true,
                            locked: false,
                            opacity: 1.0,
                            asset_path: None,
                        },
                    ],
                    camera_keyframes: Vec::new(),
                }],
            }],
            audio_tracks: vec![
                AudioTrack {
                    id: uuid::Uuid::new_v4().to_string(),
                    name: "Dialogue".to_string(),
                    muted: false,
                    solo: false,
                    locked: false,
                    volume: 1.0,
                    clips: Vec::new(),
                },
                AudioTrack {
                    id: uuid::Uuid::new_v4().to_string(),
                    name: "SFX / Music".to_string(),
                    muted: false,
                    solo: false,
                    locked: false,
                    volume: 0.85,
                    clips: Vec::new(),
                },
            ],
            markers: Vec::new(),
        }
    }
}
