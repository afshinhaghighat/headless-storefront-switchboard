/** Demo-only colors for option values, used by swatches and artwork. */
export const swatch: Record<string, string> = {
  "Sea Glass": "#8fc1b5",
  Ember: "#d4572a",
  Chalk: "#efe9dc",
  Moss: "#6b7d45",
  Navy: "#2b3c5a",
  Rust: "#b5532c",
  Olive: "#6f6a3a",
  Sand: "#d9c39a",
  Speckle: "#e9e1d0",
  Slate: "#5b6670",
  Natural: "#e3d8c3",
  Indigo: "#34407a",
  Dot: "#c49a6c",
  Grid: "#a9805a",
  Lined: "#8e6a4b",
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
  return defaultArtworkColor[artwork] ?? "#c3913f";
}
