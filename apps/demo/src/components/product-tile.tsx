import type { Product } from "@/lib/products";

export function ProductTile({
  product,
  size = "md",
}: {
  product: Product;
  size?: "md" | "lg";
}) {
  return (
    <div
      className={`grid aspect-square place-items-center rounded-2xl ${product.tile} ${
        size === "lg" ? "text-8xl" : "text-5xl"
      }`}
      aria-hidden
    >
      <span className="opacity-80">{product.glyph}</span>
    </div>
  );
}
