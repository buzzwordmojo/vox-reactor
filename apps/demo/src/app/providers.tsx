"use client";

import { useMemo, type ReactNode } from "react";
import {
  VoxReactorProvider,
  type VoxReactorAdapter,
  type VoxReactorConfig,
} from "@vox-reactor/react";
import { CartProvider } from "@/lib/cart";
import { FeedbackProvider } from "@/lib/feedback";
import { FormProvider } from "@/lib/form";
import { ThemeProvider } from "@/lib/theme";
import { VoiceSessionProvider } from "@/lib/voice-session";
import { systemInstructions, tools } from "@/lib/voice-tools";

const adapter: VoxReactorAdapter = {
  getRealtimeToken: async (provider) => {
    const res = await fetch("/api/realtime-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Couldn't start voice");
    return data;
  },
};

export function Providers({ children }: { children: ReactNode }) {
  const config: VoxReactorConfig = useMemo(
    () => ({
      adapter,
      tools,
      systemInstructions,
      defaultProvider: "openai",
      autoFallback: false,
      voice: "marin",
    }),
    []
  );

  return (
    <VoxReactorProvider config={config}>
      <ThemeProvider>
        <CartProvider>
          <FormProvider>
            <FeedbackProvider>
              <VoiceSessionProvider>{children}</VoiceSessionProvider>
            </FeedbackProvider>
          </FormProvider>
        </CartProvider>
      </ThemeProvider>
    </VoxReactorProvider>
  );
}
