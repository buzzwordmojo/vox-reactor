// A small fictional catalog. "Parcel & Pine" is invented for the demo.

export type Category = "notebooks" | "pens" | "bags" | "mugs";

export interface Product {
  slug: string;
  name: string;
  category: Category;
  price: number;
  colors: string[];
  blurb: string;
  description: string;
  /** Tailwind classes for the product tile */
  tile: string;
  glyph: string;
}

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: "notebooks", label: "Notebooks" },
  { id: "pens", label: "Pens" },
  { id: "bags", label: "Bags" },
  { id: "mugs", label: "Mugs" },
];

export const PRODUCTS: Product[] = [
  {
    slug: "trail-notebook",
    name: "Trail Notebook",
    category: "notebooks",
    price: 14,
    colors: ["moss", "rust", "slate"],
    blurb: "Pocket notebook with a waxed cover.",
    description:
      "Ninety-six dot-grid pages, a waxed cotton cover that shrugs off rain, and a ribbon you will actually use. Fits a back pocket.",
    tile: "bg-emerald-200 text-emerald-900",
    glyph: "✎",
  },
  {
    slug: "studio-sketchbook",
    name: "Studio Sketchbook",
    category: "notebooks",
    price: 26,
    colors: ["black", "sand"],
    blurb: "Heavy paper that takes ink and wash.",
    description:
      "A4 lay-flat binding, 160gsm paper that holds markers without bleed-through, and a linen cover built for a studio floor.",
    tile: "bg-stone-300 text-stone-900",
    glyph: "◐",
  },
  {
    slug: "field-ledger",
    name: "Field Ledger",
    category: "notebooks",
    price: 19,
    colors: ["navy", "tan"],
    blurb: "Ruled columns for counting things.",
    description:
      "Four-column ruling for inventories, tallies and trip logs. Numbered pages and an index in the front.",
    tile: "bg-sky-200 text-sky-900",
    glyph: "≡",
  },
  {
    slug: "brass-pen",
    name: "Brass Pen",
    category: "pens",
    price: 38,
    colors: ["brass", "copper"],
    blurb: "Solid brass that patinas with you.",
    description:
      "Machined from a single brass rod. Takes standard gel refills, weighs enough to feel deliberate, and darkens where your hand rests.",
    tile: "bg-amber-200 text-amber-900",
    glyph: "✒",
  },
  {
    slug: "click-pen-set",
    name: "Click Pen Set",
    category: "pens",
    price: 12,
    colors: ["assorted"],
    blurb: "Five colours, one satisfying click.",
    description:
      "A set of five 0.5mm gel pens in black, blue, red, green and violet. The click is loud on purpose.",
    tile: "bg-violet-200 text-violet-900",
    glyph: "✐",
  },
  {
    slug: "canvas-tote",
    name: "Canvas Tote",
    category: "bags",
    price: 32,
    colors: ["natural", "olive", "black"],
    blurb: "Heavy canvas, long handles.",
    description:
      "18oz cotton canvas with an inside pocket sized for a notebook and a pen loop on the strap. Carries groceries or a laptop.",
    tile: "bg-lime-200 text-lime-900",
    glyph: "◫",
  },
  {
    slug: "roll-top-pack",
    name: "Roll-Top Pack",
    category: "bags",
    price: 89,
    colors: ["charcoal", "ochre"],
    blurb: "Weatherproof daypack that expands.",
    description:
      "A 20-litre roll-top that grows to 26, with a padded laptop sleeve and a side pocket that fits a water bottle.",
    tile: "bg-orange-200 text-orange-900",
    glyph: "▣",
  },
  {
    slug: "camp-mug",
    name: "Camp Mug",
    category: "mugs",
    price: 18,
    colors: ["white", "forest", "red"],
    blurb: "Enamel steel, survives a campfire.",
    description:
      "A 12oz enamel-on-steel mug with a rolled rim. Goes on a stove, in a pack, or on your desk with a chip in it you will grow fond of.",
    tile: "bg-rose-200 text-rose-900",
    glyph: "☕",
  },
  {
    slug: "stoneware-mug",
    name: "Stoneware Mug",
    category: "mugs",
    price: 24,
    colors: ["speckle", "glaze blue"],
    blurb: "Hand-thrown, holds heat.",
    description:
      "Thrown on a wheel, so no two match. Thick walls keep coffee hot through a long meeting.",
    tile: "bg-teal-200 text-teal-900",
    glyph: "◍",
  },
];

export function getProduct(slug: string): Product | undefined {
  return PRODUCTS.find((p) => p.slug === slug);
}

export function formatPrice(n: number): string {
  return `$${n.toFixed(2)}`;
}
