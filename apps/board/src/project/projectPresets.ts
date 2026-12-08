export interface ResolutionPreset {
  id: string;
  label: string;
  aspect: string;
  width: number;
  height: number;
}

export const RESOLUTION_PRESETS: ResolutionPreset[] = [
  { id: "hd-16-9", label: "16:9 HD", aspect: "16:9", width: 1920, height: 1080 },
  { id: "uhd-4k", label: "4K UHD", aspect: "16:9", width: 3840, height: 2160 },
  { id: "scope-239", label: "2.39:1 Scope", aspect: "2.39:1", width: 2560, height: 1080 },
  { id: "classic-4-3", label: "4:3 Classic", aspect: "4:3", width: 1440, height: 1080 },
  { id: "vert-9-16", label: "9:16 Vertical", aspect: "9:16", width: 1080, height: 1920 },
  { id: "square-1-1", label: "1:1 Square", aspect: "1:1", width: 1080, height: 1080 },
  { id: "hd-720", label: "720p HD", aspect: "16:9", width: 1280, height: 720 },
];

export const FPS_PRESETS: number[] = [12, 15, 23.976, 24, 25, 30, 60];
