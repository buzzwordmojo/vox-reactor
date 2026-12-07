import { inject, type App, type InjectionKey } from "vue";
import type { VoxReactorConfig } from "@vox-reactor/core";

export const VOX_CONFIG_KEY: InjectionKey<VoxReactorConfig> = Symbol("vox-reactor-config");

/**
 * Vue plugin: makes the config available to every `useRealtimeVoice()`.
 *
 *   app.use(createVoxReactor({ adapter, tools, systemInstructions }))
 */
export function createVoxReactor(config: VoxReactorConfig) {
  return {
    install(app: App) {
      app.provide(VOX_CONFIG_KEY, config);
    },
  };
}

export function useVoxReactorConfig(): VoxReactorConfig {
  const config = inject(VOX_CONFIG_KEY, null);
  if (!config) {
    throw new Error("useVoxReactorConfig needs app.use(createVoxReactor(config)) first");
  }
  return config;
}
