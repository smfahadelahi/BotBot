/**
 * Dictation service.
 *  - Web: real speech recognition via the Web Speech API when available.
 *  - Native: records real microphone audio with expo-audio, then either
 *    transcribes it through the backend (`POST /stt`) when configured, or —
 *    in mock mode — returns a simulated transcript so the flow is testable
 *    end-to-end without credentials.
 */

import { AudioModule, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';

import { env } from '@/config/env';
import { resolveBackend } from '@/services/aiSettings';
import { authHeader } from '@/api/client';

export type DictationMode = 'web-speech' | 'backend' | 'mock';

export interface DictationCallbacks {
  onPartial: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult:
    | ((event: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void)
    | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

function getWebRecognition(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as (new () => SpeechRecognitionLike) | null;
}

export function webSpeechAvailable(): boolean {
  return getWebRecognition() !== null;
}

const MOCK_TRANSCRIPTS = [
  'Draft a short reply confirming the Thursday deadline.',
  'Pull this week’s invoices and flag anything due soon.',
  'Check my inbox and tell me only what is urgent.',
  'Move my two o’clock to tomorrow and let them know.',
];

let mockIndex = Math.floor(Math.random() * MOCK_TRANSCRIPTS.length);

export function nextMockTranscript(): string {
  mockIndex = (mockIndex + 1) % MOCK_TRANSCRIPTS.length;
  return MOCK_TRANSCRIPTS[mockIndex];
}

type NativeRecorder = InstanceType<typeof AudioModule.AudioRecorder>;

export class DictationSession {
  private recognition: SpeechRecognitionLike | null = null;
  private recorder: NativeRecorder | null = null;
  private stopped = false;
  private finalEmitted = false;
  private accumulated = '';
  private mode: DictationMode = 'mock';

  constructor(private callbacks: DictationCallbacks) {}

  async start(): Promise<DictationMode> {
    this.stopped = false;
    this.finalEmitted = false;
    this.accumulated = '';

    const Ctor = getWebRecognition();
    if (Ctor) {
      return this.startWebRecognition(Ctor);
    }
    return this.startNativeRecording();
  }

  private startWebRecognition(Ctor: new () => SpeechRecognitionLike): DictationMode {
    this.mode = 'web-speech';
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let interim = '';
      let finalText = '';
      for (let i = 0; i < event.results.length; i++) {
        const r = event.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      if (interim) this.callbacks.onPartial(interim);
      if (finalText) {
        this.accumulated = finalText;
        this.callbacks.onPartial(finalText);
      }
    };
    rec.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        this.callbacks.onError('Microphone access is denied — allow it in your browser or system settings.');
      } else if (event.error !== 'aborted' && event.error !== 'no-speech' && event.error !== 'audio-capture') {
        this.callbacks.onError('Dictation stopped unexpectedly. Try again.');
      }
    };
    rec.onend = () => {
      if (!this.stopped || this.finalEmitted) return;
      const text = this.accumulated.trim();
      if (text) {
        this.finalEmitted = true;
        this.callbacks.onFinal(text);
      }
    };
    this.recognition = rec;
    try {
      rec.start();
    } catch {
      this.callbacks.onError('Dictation could not start. Try again.');
    }
    return this.mode;
  }

  private async startNativeRecording(): Promise<DictationMode> {
    this.mode = resolveBackend() === 'demo' ? 'mock' : 'backend';
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true }).catch(() => undefined);
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        this.callbacks.onError('Microphone access is denied — allow it for BotBot in Settings.');
        return this.mode;
      }
      // eslint-disable-next-line import/namespace -- constructed via the module namespace at runtime
      const recorder = new AudioModule.AudioRecorder(RecordingPresets.LOW_QUALITY);
      await recorder.prepareToRecordAsync();
      recorder.record();
      this.recorder = recorder;
    } catch {
      // Recorder unavailable — the mock/backend transcript path still completes
      // the dictation flow so the UI never dead-ends.
      this.recorder = null;
    }
    return this.mode;
  }

  async stop(): Promise<void> {
    this.stopped = true;

    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
      // The final result arrives via onend; nothing else to do here.
      return;
    }

    let audioUri: string | null = null;
    if (this.recorder) {
      try {
        await this.recorder.stop();
        audioUri = this.recorder.uri;
      } catch {
        audioUri = null;
      }
      this.recorder = null;
    }

    if (this.mode === 'mock') {
      await new Promise((r) => setTimeout(r, 600));
      if (this.stopped && !this.finalEmitted) {
        this.finalEmitted = true;
        this.callbacks.onFinal(nextMockTranscript());
      }
      return;
    }

    try {
      const text = await transcribeViaBackend(audioUri);
      if (this.stopped && !this.finalEmitted) {
        this.finalEmitted = true;
        if (text) {
          this.callbacks.onFinal(text);
        } else {
          // Live mode never fabricates a transcript — surface the failure.
          this.callbacks.onError('Transcription returned no text. Try again or type instead.');
        }
      }
    } catch (err) {
      this.callbacks.onError(err instanceof Error ? err.message : 'Transcription failed');
    }
  }

  cancel(): void {
    this.stopped = true;
    this.finalEmitted = true;
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch {
        // ignore
      }
    }
    if (this.recorder) {
      void this.recorder.stop().catch(() => undefined);
      this.recorder = null;
    }
    this.accumulated = '';
  }
}

async function transcribeViaBackend(audioUri: string | null): Promise<string> {
  if (!env.apiBaseUrl) throw new Error("Voice transcription isn't configured in this mode — type your message instead.");
  const form = new FormData();
  if (audioUri) {
    form.append('audio', {
      uri: audioUri,
      name: 'dictation.m4a',
      type: 'audio/m4a',
    } as unknown as Blob);
  }
  const res = await fetch(`${env.apiBaseUrl}/stt`, {
    method: 'POST',
    headers: authHeader(),
    body: form,
  });
  if (!res.ok) throw new Error('Transcription service unavailable');
  const json = (await res.json()) as { text?: string };
  return json.text ?? '';
}
