"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Minus, Plus, X } from "lucide-react";
import { ProductTile } from "@/components/product-tile";
import { TrySaying } from "@/components/try-saying";
import { useCart } from "@/lib/cart";
import { formatPrice, getProduct } from "@/lib/products";

function CheckoutNotice() {
  const checkout = useSearchParams().get("checkout");
  if (!checkout) return null;
  return (
    <div className="rounded-2xl border border-accent bg-surface p-4 text-sm">
      <strong>Checkout is pretend.</strong> This is a demo of voice control. Nothing
      is for sale and no card will ever be asked for.
    </div>
  );
}

export default function CartPage() {
  const { lines, total, setQuantity, remove, clear } = useCart();

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <h1 className="font-display text-4xl font-bold tracking-tight">Your cart</h1>
        {lines.length > 0 && (
          <button onClick={clear} className="text-sm text-ink-2 hover:text-ink">
            Empty cart
          </button>
        )}
      </div>

      <Suspense>
        <CheckoutNotice />
      </Suspense>

      {lines.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line p-12 text-center">
          <p className="text-ink-2">Nothing here yet.</p>
          <Link href="/shop" className="mt-3 inline-block font-medium text-accent">
            Go find something →
          </Link>
        </div>
      ) : (
        <div className="grid gap-8 md:grid-cols-[1fr_18rem]">
          <ul className="divide-y divide-line rounded-3xl border border-line bg-surface">
            {lines.map((line) => {
              const p = getProduct(line.slug);
              if (!p) return null;
              return (
                <li key={`${line.slug}-${line.color}`} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
                  <div className="w-16 shrink-0">
                    <ProductTile product={p} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link href={`/shop/${p.slug}`} className="font-medium hover:text-accent">
                      {p.name}
                    </Link>
                    <p className="text-sm capitalize text-ink-2">{line.color}</p>
                  </div>
                  <div className="order-last flex items-center gap-2 sm:order-none">
                    <button
                      onClick={() => setQuantity(line.slug, line.quantity - 1)}
                      aria-label={`One fewer ${p.name}`}
                      className="grid size-9 place-items-center rounded-full border border-line sm:size-7"
                    >
                      <Minus className="size-3" />
                    </button>
                    <span className="w-5 text-center tabular-nums" aria-label={`Quantity ${line.quantity}`}>{line.quantity}</span>
                    <button
                      onClick={() => setQuantity(line.slug, line.quantity + 1)}
                      aria-label={`One more ${p.name}`}
                      className="grid size-9 place-items-center rounded-full border border-line sm:size-7"
                    >
                      <Plus className="size-3" />
                    </button>
                  </div>
                  <span className="order-last ml-auto w-20 text-right tabular-nums sm:order-none sm:ml-0">
                    {formatPrice(p.price * line.quantity)}
                  </span>
                  <button
                    onClick={() => remove(line.slug)}
                    aria-label={`Remove ${p.name}`}
                    className="grid size-9 place-items-center text-ink-2 hover:text-ink"
                  >
                    <X aria-hidden className="size-4" />
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="h-fit rounded-3xl border border-line bg-surface p-6">
            <div className="flex justify-between text-lg">
              <span>Total</span>
              <span className="font-semibold tabular-nums">{formatPrice(total)}</span>
            </div>
            <p className="mt-2 text-xs text-ink-2">Pretend money. Nothing is charged.</p>
          </div>
        </div>
      )}

      <TrySaying phrases={["What's in my cart?", "Remove the camp mug", "Check out"]} />
    </div>
  );
}
