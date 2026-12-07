"use client";

import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react";
import type { VoxReactorConfig } from "@vox-reactor/core";

// Adapter and config types live in @vox-reactor/core so every binding shares them.
export type { VoxReactorAdapter, VoxReactorConfig } from "@vox-reactor/core";

// ═══════════════════════════════════════════════════════════
// Context
// ═══════════════════════════════════════════════════════════

const VoxReactorContext = createContext<VoxReactorConfig | null>(null);

export function VoxReactorProvider({
  config,
  children,
}: {
  config: VoxReactorConfig;
  children: ReactNode;
}) {
  const value = useMemo(() => config, [config]);
  return (
    <VoxReactorContext.Provider value={value}>
      {children}
    </VoxReactorContext.Provider>
  );
}

export function useVoxReactorConfig(): VoxReactorConfig {
  const ctx = useContext(VoxReactorContext);
  if (!ctx) {
    throw new Error(
      "useVoxReactorConfig must be used within a <VoxReactorProvider>"
    );
  }
  return ctx;
}
