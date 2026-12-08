import type { ReactNode } from "react";
import { TrySaying } from "@/components/try-saying";

export const metadata = { title: "Docs — Vox Reactor demo" };

const SECTIONS = [
  { id: "install", label: "Install" },
  { id: "adapter", label: "Adapter" },
  { id: "token-route", label: "Token route" },
  { id: "tools", label: "Tools" },
  { id: "hooks", label: "Hooks" },
  { id: "screen-readers", label: "Screen readers" },
  { id: "tutorials", label: "Tutorials" },
  { id: "vue", label: "Vue" },
  { id: "svelte", label: "Svelte" },
  { id: "web-component", label: "Web component" },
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
            Tools are ordinary function definitions. This site has twenty, including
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
        <Section id="screen-readers" title="Screen readers & any page">
          <p className="text-ink-2">
            The page tools read your app the way a screen reader does: landmarks, headings, roles,
            accessible names, and states like required, invalid and expanded. Add them and the
            assistant can describe and operate any well-annotated page, with no tool code of your
            own. Good ARIA is the whole API.
          </p>
          <Code>{`
import { A11Y_TOOLS, A11Y_INSTRUCTIONS, runA11yTool } from "@vox-reactor/react";

const config = {
  tools: [...A11Y_TOOLS, ...myTools],
  systemInstructions: myPrompt + "\n\n" + A11Y_INSTRUCTIONS,
};

useRealtimeVoice({
  onToolCall: async (name, args) =>
    (await runA11yTool(name, args)) ?? myHandler(name, args),
});`}</Code>
          <p className="text-ink-2">
            For screen reader users, <code className="font-mono">announce(text)</code> speaks through
            their own screen reader (an aria-live region) instead of over it, and{" "}
            <code className="font-mono">observeLiveRegions()</code> lets the model hear your alerts
            and status messages. Mark your voice UI <code className="font-mono">data-vox-ignore</code>,
            keep sensitive fields out with <code className="font-mono">data-vox-private</code>, and
            require spoken confirmation with <code className="font-mono">data-vox-confirm</code>.
          </p>
          <p className="text-ink-2">
            Try it here: turn on <strong>Page-reading only</strong> in Settings and this site’s own
            tools switch off. Everything still works through the page itself.
          </p>
        </Section>

        <Section id="tutorials" title="Tutorials">
          <p className="text-ink-2">
            A tutorial is a list of steps the learner completes by voice. Task steps are checked against
            your app&apos;s real state; question steps check the spoken answer with your code. Hints and
            revealed answers cost points, and at the end the assistant reads out a grade the app worked
            out, not one the model made up.
          </p>
          <Code>{`
import { TutorialRunner, TUTORIAL_TOOLS, TUTORIAL_INSTRUCTIONS,
         runTutorialTool } from "@vox-reactor/react";

const runner = new TutorialRunner({
  id: "basics", title: "Voice basics",
  steps: [
    { id: "add", title: "Add to cart", goal: "Put a tote in your cart.",
      hints: ["Name the product and a colour."], answer: "Say: add a tote.",
      begin: (c) => c.cartCount,                  // baseline when the step starts
      check: (c, before) => c.cartCount > before }, // passed only by a real change
    { id: "q", kind: "quiz", title: "Bargain", goal: "What's the cheapest item?",
      answer: "The pen set.", accept: (said) => /pen set/i.test(said) },
  ],
}, () => ({ cartCount: cart.count }));

// Give the model TUTORIAL_TOOLS + TUTORIAL_INSTRUCTIONS, then:
onToolCall: (name, args) => runTutorialTool(runner, name, args) ?? myTools(name, args)
runner.onEvent((e) => session.sendProactivePrompt(e.prompt)); // "step passed", the grade
// after state changes: runner.check(); on each user message: runner.offerAnswer(text)`}</Code>
          <p className="text-ink-2">
            The runner is just state: draw it however you like. The{" "}
            <a href="/tutorial" className="font-medium text-accent underline-offset-4 hover:underline">
              tutorial page
            </a>{" "}
            renders it as an ordinary stepper you can click or talk through. The assistant reads the same
            history (attempts, hints, results), so it knows what worked and what didn&apos;t.
          </p>
        </Section>

        <Section id="vue" title="Vue">
          <p className="text-ink-2">
            The session engine lives in <code className="font-mono">@vox-reactor/core</code> as{" "}
            <code className="font-mono">VoxSession</code>. The React hook and the Vue composable are thin
            bindings over it, so both get the same tools, page reading, and cost metering.
          </p>
          <Code>{`
// main.ts
import { createVoxReactor } from "@vox-reactor/vue";
app.use(createVoxReactor({ adapter, tools, systemInstructions }));

// Any component
const voice = useRealtimeVoice({ onToolCall: runTool });
voice.connect();
voice.isSpeaking.value;   // state arrives as refs
voice.usage.value.costUsd;`}</Code>
          <p className="text-ink-2">
            <a href="/vue" className="font-medium text-accent underline-offset-4 hover:underline">
              Try the Vue demo
            </a>
            : a packing list built with a plain <code className="font-mono">reactive()</code> store.
          </p>
        </Section>

        <Section id="svelte" title="Svelte">
          <p className="text-ink-2">
            <code className="font-mono">@vox-reactor/svelte</code> returns a Svelte store, so{" "}
            <code className="font-mono">$voice</code> works in Svelte 4 and 5. Inside a component the session
            disconnects when it is destroyed.
          </p>
          <Code>{`
<script>
  import { useRealtimeVoice } from "@vox-reactor/svelte";
  const voice = useRealtimeVoice({ onToolCall: runTool }, config);
</script>

<button onclick={() => voice.connect()}>
  {$voice.isSpeaking ? "Speaking…" : "Talk"}
</button>
<p>{$voice.streamingTranscript}</p>`}</Code>
          <p className="text-ink-2">
            <a href="/svelte" className="font-medium text-accent underline-offset-4 hover:underline">
              Try the Svelte demo
            </a>
            : a task board driven by one <code className="font-mono">$state</code> object.
          </p>
        </Section>

        <Section id="web-component" title="Web component">
          <p className="text-ink-2">
            For sites with no framework at all, <code className="font-mono">&lt;vox-mic&gt;</code> is a complete
            assistant in one 13 KB script. It reads and operates the page through its accessibility tree, so it
            needs no tools to be useful. Add your own with the <code className="font-mono">tools</code> and{" "}
            <code className="font-mono">onToolCall</code> properties.
          </p>
          <Code>{`
<!-- vox-mic.js = packages/element/dist/vox-mic.global.js, served from your site -->
<script src="/vox-mic.js"></script>
<vox-mic
  token-endpoint="/api/realtime-token"
  label="Ask about this page"
  instructions="You help visitors of our bakery."
></vox-mic>

<script>
  const mic = document.querySelector("vox-mic");
  mic.tools = [{ type: "function", name: "checkStock", ... }];
  mic.onToolCall = async (name, args) => ({ success: true, message: "In stock" });
  mic.addEventListener("vox-tool", (e) => console.log(e.detail));
</script>`}</Code>
          <p className="text-ink-2">
            Attributes: <code className="font-mono">token-endpoint</code>, <code className="font-mono">instructions</code>,{" "}
            <code className="font-mono">label</code>, <code className="font-mono">voice</code>,{" "}
            <code className="font-mono">greeting</code>, <code className="font-mono">max-minutes</code>,{" "}
            <code className="font-mono">usage-endpoint</code>, <code className="font-mono">page-tools=&quot;off&quot;</code>{" "}
            and <code className="font-mono">inline</code>. Theme it with CSS variables such as{" "}
            <code className="font-mono">--vox-accent</code>, or with <code className="font-mono">::part()</code>.
          </p>
          <p className="text-ink-2">
            <a href="/element" className="font-medium text-accent underline-offset-4 hover:underline">
              Try the web component demo
            </a>
            : a static bakery page whose only voice code is those two tags.
          </p>
        </Section>
      </div>
    </div>
  );
}
