import type { ReactNode } from "react";
import { TrySaying } from "@/components/try-saying";

export const metadata = { title: "Docs — Vox Reactor demo" };

const SECTIONS = [
  { id: "install", label: "Install" },
  { id: "adapter", label: "Adapter" },
  { id: "token-route", label: "Token route" },
  { id: "tools", label: "Tools" },
  { id: "hooks", label: "Hooks" },
];

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-2xl border border-line bg-ink p-5 font-mono text-[13px] leading-relaxed text-paper">
      <code>{children.trim()}</code>
    </pre>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-4">
      <h2 className="font-display text-2xl font-bold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

export default function Docs() {
  return (
    <div className="grid gap-12 md:grid-cols-[12rem_1fr]">
      <aside className="hidden md:block">
        <nav className="sticky top-24 space-y-1 text-sm">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="block rounded-lg px-3 py-1.5 text-ink-2 hover:bg-surface hover:text-ink">
              {s.label}
            </a>
          ))}
        </nav>
      </aside>

      <div className="min-w-0 space-y-14">
        <div className="space-y-4">
          <h1 className="font-display text-4xl font-bold tracking-tight">Using Vox Reactor</h1>
          <p className="text-lg text-ink-2">
            Hooks only. No UI ships with the library; you build the mic button and
            panels you want (like the one at the bottom of this page) on top of
            <code className="mx-1 font-mono text-base">useRealtimeVoice</code>.
          </p>
          <TrySaying phrases={["Show me the hooks", "Scroll to the token route", "Go to the top"]} />
        </div>

        <Section id="install" title="Install">
          <Code>{`bun add @vox-reactor/core @vox-reactor/react`}</Code>
        </Section>

        <Section id="adapter" title="Adapter">
          <p className="text-ink-2">
            The adapter tells Vox Reactor how to reach your backend. The only
            required method fetches a short-lived token, so your real API key never
            reaches the browser.
          </p>
          <Code>{`
const adapter: VoxReactorAdapter = {
  getRealtimeToken: async (provider) => {
    const res = await fetch("/api/realtime-token", {
      method: "POST",
      body: JSON.stringify({ provider }),
    });
    return res.json(); // { token }
  },
};

<VoxReactorProvider config={{ adapter, tools, systemInstructions }}>
  {children}
</VoxReactorProvider>`}</Code>
        </Section>

        <Section id="token-route" title="Token route">
          <p className="text-ink-2">
            A server route mints an ephemeral OpenAI Realtime key. The model is bound
            to the key here; the browser never names it.
          </p>
          <Code>{`
// app/api/realtime-token/route.ts
const res = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
  method: "POST",
  headers: { Authorization: \`Bearer \${process.env.OPENAI_API_KEY}\` },
  body: JSON.stringify({
    expires_after: { anchor: "created_at", seconds: 60 },
    session: { type: "realtime", model: "gpt-realtime-mini" },
  }),
});
const { value } = await res.json();
return Response.json({ token: value });`}</Code>
        </Section>

        <Section id="tools" title="Tools">
          <p className="text-ink-2">
            Tools are ordinary function definitions. This site has thirteen, including
            the navigation one built by a helper:
          </p>
          <Code>{`
const tools = [
  createNavigationTool({
    routes: ["/", "/shop", "/cart", "/docs", "/settings"],
    aliases: { basket: "/cart", "how it works": "/docs" },
  }),
  {
    type: "function",
    name: "addToCart",
    description: "Add a product to the cart.",
    parameters: {
      type: "object",
      properties: { slug: { type: "string", enum: slugs } },
      required: ["slug"],
    },
  },
];`}</Code>
        </Section>

        <Section id="hooks" title="Hooks">
          <p className="text-ink-2">
            <code className="font-mono">useRealtimeVoice</code> runs the session and
            routes every tool call to your handler. Whatever you return goes back to
            the model, so it can confirm or recover.
          </p>
          <Code>{`
const voice = useRealtimeVoice({
  onToolCall: async (name, args) => {
    if (name === "addToCart") {
      cart.add(args.slug);
      return { success: true, message: "Added" };
    }
    return { success: false, message: "Unknown tool" };
  },
});

voice.connect();          // start talking
voice.isSpeaking;         // assistant audio playing
voice.streamingTranscript // live caption
voice.interruptSpeech();  // barge in`}</Code>
          <p className="text-ink-2">
            Also included: <code className="font-mono">useIdleCoaching</code> (nudges
            after silence), <code className="font-mono">useConversation</code> and
            <code className="ml-1 font-mono">useVadVoice</code> for a record-then-process
            flow.
          </p>
        </Section>
      </div>
    </div>
  );
}
