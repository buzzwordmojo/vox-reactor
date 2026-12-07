"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getProduct } from "./products";

export interface CartLine {
  slug: string;
  quantity: number;
  color: string;
}

interface CartApi {
  lines: CartLine[];
  /** Always-current lines, for event handlers that outlive a render */
  linesRef: React.RefObject<CartLine[]>;
  count: number;
  total: number;
  add: (slug: string, quantity?: number, color?: string) => CartLine | null;
  remove: (slug: string) => boolean;
  setQuantity: (slug: string, quantity: number) => void;
  clear: () => void;
}

const CartContext = createContext<CartApi | null>(null);
const STORAGE_KEY = "vox-demo-cart";

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const linesRef = useRef<CartLine[]>([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      if (Array.isArray(saved)) {
        linesRef.current = saved;
        setLines(saved);
      }
    } catch {
      // ignore a corrupt cart
    }
  }, []);

  const commit = useCallback((next: CartLine[]) => {
    linesRef.current = next;
    setLines(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, []);

  const add = useCallback(
    (slug: string, quantity = 1, color?: string) => {
      const product = getProduct(slug);
      if (!product) return null;
      const chosen =
        color && product.colors.includes(color) ? color : product.colors[0];
      const current = linesRef.current;
      const existing = current.find(
        (l) => l.slug === slug && l.color === chosen
      );
      const line: CartLine = existing
        ? { ...existing, quantity: existing.quantity + quantity }
        : { slug, quantity, color: chosen };
      commit(
        existing
          ? current.map((l) => (l === existing ? line : l))
          : [...current, line]
      );
      return line;
    },
    [commit]
  );

  const remove = useCallback(
    (slug: string) => {
      const current = linesRef.current;
      if (!current.some((l) => l.slug === slug)) return false;
      commit(current.filter((l) => l.slug !== slug));
      return true;
    },
    [commit]
  );

  const setQuantity = useCallback(
    (slug: string, quantity: number) => {
      commit(
        linesRef.current
          .map((l) => (l.slug === slug ? { ...l, quantity } : l))
          .filter((l) => l.quantity > 0)
      );
    },
    [commit]
  );

  const clear = useCallback(() => commit([]), [commit]);

  const value = useMemo<CartApi>(() => {
    const count = lines.reduce((n, l) => n + l.quantity, 0);
    const total = lines.reduce(
      (sum, l) => sum + (getProduct(l.slug)?.price ?? 0) * l.quantity,
      0
    );
    return { lines, linesRef, count, total, add, remove, setQuantity, clear };
  }, [lines, add, remove, setQuantity, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartApi {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
