/** Demo-only colors for option values, used by swatches and artwork. */
export const swatch: Record<string, string> = {
  "Sea Glass": "#8fc1b5",
  Ember: "#c2283b",
  Chalk: "#f1f1ee",
  Moss: "#6b7d45",
  Navy: "#2b3c5a",
  Rust: "#9f2f45",
  Olive: "#6f6a3a",
  Sand: "#cfcac3",
  Speckle: "#ecebe8",
  Slate: "#5b6670",
  Natural: "#e4e4e2",
  Indigo: "#34407a",
  Dot: "#e879a9",
  Grid: "#6b7280",
  Lined: "#3f3f8f",
};

export const defaultArtworkColor: Record<string, string> = {
  mug: swatch["Sea Glass"],
  cap: swatch.Moss,
  tote: swatch.Olive,
  notebook: swatch.Dot,
  dripper: swatch.Speckle,
  apron: swatch.Natural,
};

export function colorFor(options: Record<string, string> | undefined, artwork: string): string {
  if (options) {
    for (const value of Object.values(options)) if (swatch[value]) return swatch[value];
  }
  return defaultArtworkColor[artwork] ?? "#db2777";
}
