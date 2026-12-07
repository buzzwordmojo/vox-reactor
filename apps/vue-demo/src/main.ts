import { createApp } from "vue";
import { createVoxReactor, A11Y_TOOLS, A11Y_INSTRUCTIONS } from "@vox-reactor/vue";
import App from "./App.vue";
import { tools, instructions } from "./tools";
import "./style.css";

createApp(App)
  .use(
    createVoxReactor({
      adapter: {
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
      },
      tools: [...tools, ...A11Y_TOOLS],
      systemInstructions: `${instructions}\n\n${A11Y_INSTRUCTIONS}`,
      defaultProvider: "openai",
      autoFallback: false,
    })
  )
  .mount("#app");
