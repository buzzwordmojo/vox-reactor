import Link from "next/link";
import { ProductTile } from "@/components/product-tile";
import { TrySaying } from "@/components/try-saying";
import { CATEGORIES, PRODUCTS, formatPrice, type Category } from "@/lib/products";

export const metadata = { title: "Shop — Vox Reactor demo" };

export default async function Shop({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  const active = CATEGORIES.some((c) => c.id === category)
    ? (category as Category)
    : null;
  const products = active ? PRODUCTS.filter((p) => p.category === active) : PRODUCTS;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-medium text-ink-2">Parcel &amp; Pine · a pretend shop</p>
        <h1 className="mt-1 font-display text-4xl font-bold tracking-tight">
          {active ? CATEGORIES.find((c) => c.id === active)?.label : "Everything"}
        </h1>
      </div>

      <div className="flex flex-wrap gap-2">
        <FilterChip href="/shop" label="All" active={!active} />
        {CATEGORIES.map((c) => (
          <FilterChip
            key={c.id}
            href={`/shop?category=${c.id}`}
            label={c.label}
            active={active === c.id}
          />
        ))}
      </div>

      <TrySaying phrases={["Show me the bags", "Open the camp mug", "Which pen is cheapest?"]} />

      <ul className="grid grid-cols-2 gap-5 md:grid-cols-3">
        {products.map((p) => (
          <li key={p.slug}>
            <Link href={`/shop/${p.slug}`} className="group block">
              <div className="transition-transform group-hover:-translate-y-1">
                <ProductTile product={p} />
              </div>
              <div className="mt-3 flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2">
                <h2 className="font-display text-lg font-semibold group-hover:text-accent">
                  {p.name}
                </h2>
                <span className="text-sm text-ink-2">{formatPrice(p.price)}</span>
              </div>
              <p className="text-sm text-ink-2">{p.blurb}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FilterChip({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
        active
          ? "border-ink bg-ink text-paper"
          : "border-line bg-surface text-ink-2 hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );
}
