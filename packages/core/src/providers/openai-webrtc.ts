// ═══════════════════════════════════════════════════════════
// OpenAI Realtime API via WebRTC
// ═══════════════════════════════════════════════════════════

import type {
  RealtimeProvider,
  RealtimeSessionConfig,
  RealtimeEventHandler,
} from "./types";

/** Gain level when "muted" — low enough to suppress echo, high enough for barge-in */
const ATTENUATED_GAIN = 0.15;

/** whisper-1 is retired; this is the GA realtime transcription model */
const DEFAULT_TRANSCRIPTION_MODEL = "gpt-4o-mini-transcribe";

export class OpenAiWebRtcProvider implements RealtimeProvider {
  readonly name = "openai" as const;

  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private mediaStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private eventHandler: RealtimeEventHandler | null = null;
  private connected = false;

  get isConnected(): boolean {
    return this.connected;
  }

  onEvent(handler: RealtimeEventHandler): void {
    this.eventHandler = handler;
  }

  async connect(token: string, config: RealtimeSessionConfig): Promise<void> {
    // Get microphone
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    this.mediaStream = stream;

    // Create peer connection
    const pc = new RTCPeerConnection();
    this.pc = pc;

    // Audio element for playback
    const audioEl = document.createElement("audio");
    audioEl.autoplay = true;
    audioEl.setAttribute("playsinline", "true");
    this.audioEl = audioEl;

    pc.ontrack = (event) => {
      audioEl.srcObject = event.streams[0] ?? null;
      audioEl.play().catch(() => {});
    };

    // Route mic through a GainNode so we can attenuate (not mute) during
    // assistant speech. This suppresses speaker bleed while preserving
    // barge-in — the server VAD still receives audio, just quieter.
    const audioCtx = new AudioContext();
    this.audioCtx = audioCtx;
    const source = audioCtx.createMediaStreamSource(stream);
    const gainNode = audioCtx.createGain();
    this.gainNode = gainNode;
    const destination = audioCtx.createMediaStreamDestination();
    source.connect(gainNode);
    gainNode.connect(destination);

    // Give WebRTC the gain-processed stream instead of the raw mic
    const processedStream = destination.stream;
    processedStream.getTracks().forEach((track) => pc.addTrack(track, processedStream));

    // Data channel for events
    const dc = pc.createDataChannel("oai-events");
    this.dc = dc;

    return new Promise<void>((resolve, reject) => {
      dc.onopen = () => {
        // GA session shape: audio settings nest under audio.input /
        // audio.output and `modalities` became `output_modalities`.
        // The model is NOT set here — it is bound to the ephemeral token
        // when the server mints it (POST /v1/realtime/client_secrets).
        const transcriptionModel =
          config.transcriptionModel === undefined
            ? DEFAULT_TRANSCRIPTION_MODEL
            : config.transcriptionModel;
        dc.send(
          JSON.stringify({
            type: "session.update",
            session: {
              type: "realtime",
              output_modalities: ["audio"],
              instructions: config.instructions,
              tools: config.tools,
              tool_choice: "auto",
              audio: {
                input: {
                  turn_detection: {
                    type: "server_vad",
                    threshold: config.vadThreshold ?? 0.5,
                    prefix_padding_ms: 300,
                    silence_duration_ms: config.silenceDurationMs ?? 800,
                  },
                  ...(transcriptionModel
                    ? { transcription: { model: transcriptionModel } }
                    : {}),
                },
                output: { voice: config.voice ?? "echo" },
              },
            },
          })
        );
        this.connected = true;
        resolve();
      };

      dc.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          this.eventHandler?.(parsed);
        } catch {
          // Ignore parse errors
        }
      };

      dc.onerror = () => reject(new Error("Data channel error"));
      dc.onclose = () => {
        this.connected = false;
      };

      // WebRTC signaling
      (async () => {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);

          // GA SDP exchange. The beta shape (POST /v1/realtime?model=) was
          // removed; the model rides on the ephemeral token, so no query.
          const response = await fetch(
            "https://api.openai.com/v1/realtime/calls",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/sdp",
              },
              body: offer.sdp,
            }
          );

          if (!response.ok) {
            const errorText = await response.text().catch(() => "Unknown error");
            reject(
              new Error(
                `Connection failed: ${response.status} - ${errorText}`
              )
            );
            return;
          }

          const answerSdp = await response.text();
          await pc.setRemoteDescription({ type: "answer", sdp: answerSdp });
        } catch (err) {
          reject(
            err instanceof Error ? err : new Error("SDP exchange failed")
          );
        }
      })();
    });
  }

  disconnect(): void {
    this.connected = false;

    if (this.dc) {
      this.dc.close();
      this.dc = null;
    }
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.srcObject = null;
      this.audioEl.remove();
      this.audioEl = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.gainNode = null;
  }

  sendEvent(event: Record<string, unknown>): void {
    if (this.dc?.readyState === "open") {
      this.dc.send(JSON.stringify(event));
    }
  }

  setMicMuted(muted: boolean): void {
    if (this.gainNode) {
      this.gainNode.gain.value = muted ? ATTENUATED_GAIN : 1.0;
    }
  }
}
