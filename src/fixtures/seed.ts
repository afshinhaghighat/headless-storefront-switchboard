/**
 * The canonical seed catalog for "Tidewater Supply Co.", a fictional shop.
 *
 * Both fixture backends are generated from this one source, each rendered
 * into its own wire format. That's what lets the contract tests assert that
 * two very different APIs normalize to the same storefront.
 */

export type InventoryPolicy = "deny" | "continue";

export interface SeedVariant {
  sku: string;
  options: Record<string, string>;
  /** Price in cents. */
  price: number;
  /** Original price in cents, when the variant is on sale. */
  compareAt?: number;
  inventory: number;
  /** "continue" keeps selling below zero (backorder). */
  policy: InventoryPolicy;
  /** Days until a backordered unit ships. */
  leadDays?: number;
}

export interface SeedProduct {
  handle: string;
  title: string;
  description: string;
  vendor: string;
  artwork: string;
  tags: string[];
  options: { name: string; values: string[] }[];
  variants: SeedVariant[];
}

export const SHOP_NAME = "Tidewater Supply Co.";

export const seedCatalog: SeedProduct[] = [
  {
    handle: "enamel-camp-mug",
    title: "Enamel Camp Mug",
    description:
      "A 12 oz steel mug with a glossy enamel coat and a rolled stainless rim. Survives campfires, dish racks and being dropped off a tailgate.",
    vendor: "Tidewater Goods",
    artwork: "mug",
    tags: ["kitchen", "outdoors"],
    options: [{ name: "Color", values: ["Sea Glass", "Ember", "Chalk"] }],
    variants: [
      { sku: "MUG-SEA", options: { Color: "Sea Glass" }, price: 2400, inventory: 40, policy: "deny" },
      { sku: "MUG-EMB", options: { Color: "Ember" }, price: 1900, compareAt: 2400, inventory: 18, policy: "deny" },
      { sku: "MUG-CHK", options: { Color: "Chalk" }, price: 2400, inventory: 3, policy: "deny" },
    ],
  },
  {
    handle: "merino-watch-cap",
    title: "Merino Watch Cap",
    description:
      "Ribbed, double-layer merino knit with a deep cuff. Warm when it's wet, and soft enough to sleep in on a night ferry.",
    vendor: "Harbor Knitworks",
    artwork: "cap",
    tags: ["apparel", "winter"],
    options: [
      { name: "Color", values: ["Moss", "Navy", "Rust"] },
      { name: "Size", values: ["S", "M", "L"] },
    ],
    variants: [
      { sku: "CAP-MOS-S", options: { Color: "Moss", Size: "S" }, price: 3200, inventory: 12, policy: "deny" },
      { sku: "CAP-MOS-M", options: { Color: "Moss", Size: "M" }, price: 3200, inventory: 20, policy: "deny" },
      { sku: "CAP-MOS-L", options: { Color: "Moss", Size: "L" }, price: 3200, inventory: 9, policy: "deny" },
      { sku: "CAP-NAV-S", options: { Color: "Navy", Size: "S" }, price: 3200, inventory: 7, policy: "deny" },
      { sku: "CAP-NAV-M", options: { Color: "Navy", Size: "M" }, price: 3200, inventory: 4, policy: "deny" },
      { sku: "CAP-NAV-L", options: { Color: "Navy", Size: "L" }, price: 3200, inventory: 0, policy: "deny" },
      // Rust is a limited run, made in one size only: S and L are "not offered".
      { sku: "CAP-RST-M", options: { Color: "Rust", Size: "M" }, price: 3600, inventory: 6, policy: "deny" },
    ],
  },
  {
    handle: "waxed-canvas-tote",
    title: "Waxed Canvas Tote",
    description:
      "18 oz waxed cotton canvas, leather handles and a brass snap. Carries a week of groceries or one very large dog towel.",
    vendor: "Tidewater Goods",
    artwork: "tote",
    tags: ["bags"],
    options: [{ name: "Color", values: ["Olive", "Sand"] }],
    variants: [
      { sku: "TOTE-OLV", options: { Color: "Olive" }, price: 5800, inventory: 15, policy: "deny" },
      { sku: "TOTE-SND", options: { Color: "Sand" }, price: 5800, inventory: 0, policy: "continue", leadDays: 14 },
    ],
  },
  {
    handle: "field-notebook-trio",
    title: "Field Notebook Trio",
    description:
      "Three pocket notebooks with 48 pages of 70 gsm paper each. Stapled, rounded corners, and a ruler printed inside the back cover.",
    vendor: "Lantern Paper",
    artwork: "notebook",
    tags: ["stationery"],
    options: [{ name: "Ruling", values: ["Dot", "Grid", "Lined"] }],
    variants: [
      { sku: "NB-DOT", options: { Ruling: "Dot" }, price: 1850, compareAt: 2200, inventory: 60, policy: "deny" },
      { sku: "NB-GRD", options: { Ruling: "Grid" }, price: 1850, compareAt: 2200, inventory: 44, policy: "deny" },
      { sku: "NB-LIN", options: { Ruling: "Lined" }, price: 1850, compareAt: 2200, inventory: 5, policy: "deny" },
    ],
  },
  {
    handle: "pour-over-dripper",
    title: "Stoneware Pour-Over",
    description:
      "A single-cup dripper thrown in small batches, with spiral ribs for an even draw. Fits standard #2 filters.",
    vendor: "Kiln & Current",
    artwork: "dripper",
    tags: ["kitchen", "coffee"],
    options: [{ name: "Glaze", values: ["Speckle", "Slate"] }],
    variants: [
      { sku: "DRIP-SPK", options: { Glaze: "Speckle" }, price: 3600, inventory: 11, policy: "deny" },
      { sku: "DRIP-SLT", options: { Glaze: "Slate" }, price: 3600, inventory: 0, policy: "deny" },
    ],
  },
  {
    handle: "linen-work-apron",
    title: "Linen Work Apron",
    description:
      "Heavy stonewashed linen with cross-back straps and a split chest pocket. The spring batch sold out; the next one is on the loom.",
    vendor: "Harbor Knitworks",
    artwork: "apron",
    tags: ["apparel", "kitchen"],
    options: [{ name: "Color", values: ["Natural", "Indigo"] }],
    variants: [
      { sku: "APR-NAT", options: { Color: "Natural" }, price: 4400, inventory: 0, policy: "deny" },
      { sku: "APR-IND", options: { Color: "Indigo" }, price: 4400, inventory: 0, policy: "deny" },
    ],
  },
];

export function findSeedProduct(handle: string): SeedProduct | undefined {
  return seedCatalog.find((product) => product.handle === handle);
}

export function findSeedVariant(sku: string): { product: SeedProduct; variant: SeedVariant } | undefined {
  for (const product of seedCatalog) {
    const variant = product.variants.find((candidate) => candidate.sku === sku);
    if (variant) return { product, variant };
  }
  return undefined;
}

export function variantTitle(variant: SeedVariant): string {
  return Object.values(variant.options).join(" / ");
}
