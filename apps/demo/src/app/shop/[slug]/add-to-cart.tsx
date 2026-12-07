"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useCart } from "@/lib/cart";
import type { Product } from "@/lib/products";

export function AddToCart({ product }: { product: Product }) {
  const { add } = useCart();
  const [color, setColor] = useState(product.colors[0]);

  return (
    <div className="mt-8 space-y-5">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-2">Colour</p>
        <div className="flex flex-wrap gap-2">
          {product.colors.map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              className={`rounded-full border px-4 py-1.5 text-sm capitalize transition-colors ${
                c === color ? "border-ink bg-ink text-paper" : "border-line hover:border-ink-2"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <button
        onClick={() => {
          add(product.slug, 1, color);
          toast.success(`Added ${product.name} (${color})`);
        }}
        className="rounded-full bg-accent px-6 py-3 font-medium text-accent-ink transition-transform hover:scale-[1.02]"
      >
        Add to cart
      </button>
    </div>
  );
}
