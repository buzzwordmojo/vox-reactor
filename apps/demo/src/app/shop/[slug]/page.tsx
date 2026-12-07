import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ProductTile } from "@/components/product-tile";
import { TrySaying } from "@/components/try-saying";
import { AddToCart } from "./add-to-cart";
import { PRODUCTS, formatPrice, getProduct } from "@/lib/products";

export function generateStaticParams() {
  return PRODUCTS.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const product = getProduct((await params).slug);
  return { title: product ? `${product.name} — Vox Reactor demo` : "Not found" };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const product = getProduct((await params).slug);
  if (!product) notFound();

  return (
    <div className="space-y-8">
      <Link
        href={`/shop?category=${product.category}`}
        className="inline-flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink"
      >
        <ArrowLeft className="size-4" /> Back to {product.category}
      </Link>

      <div className="grid gap-10 md:grid-cols-2">
        <ProductTile product={product} size="lg" />
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight">{product.name}</h1>
          <p className="mt-2 text-2xl text-ink-2">{formatPrice(product.price)}</p>
          <p className="mt-6 text-lg leading-relaxed">{product.description}</p>
          <AddToCart product={product} />
        </div>
      </div>

      <TrySaying
        phrases={[
          `Add two of these in ${product.colors[product.colors.length - 1]}`,
          "Take me to my cart",
          "Show me something similar",
        ]}
      />
    </div>
  );
}
