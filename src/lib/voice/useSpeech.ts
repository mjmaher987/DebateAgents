"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type Speaker = "pro" | "con" | "judge";

const STORAGE_KEY = "da_voice_on";

/**
 * Preferred system voices per character, by name fragment, tried in order. Voice availability differs
 * per OS/browser, so every character also gets a distinct pitch/rate as a fallback that keeps them
 * distinguishable even if all three end up on the same underlying voice.
 */
const PREFS: Record<Speaker, { names: string[]; pitch: number; rate: number }> = {
  pro: { names: ["Daniel", "Arthur", "Alex", "Fred", "Google UK English Male", "Microsoft Guy", "Microsoft David"], pitch: 0.85, rate: 0.98 },
  con: { names: ["Samantha", "Karen", "Moira", "Tessa", "Google US English", "Microsoft Aria", "Microsoft Zira"], pitch: 1.1, rate: 1.05 },
  judge: { names: ["Zarvox", "Trinoids", "Ralph", "Google UK English Female", "Microsoft Jenny"], pitch: 1.35, rate: 0.95 },
};

function pickVoices(all: SpeechSynthesisVoice[]): Record<Speaker, SpeechSynthesisVoice | null> {
  const english = all.filter((v) => v.lang?.toLowerCase().startsWith("en"));
  const pool = english.length ? english : all;
  const used = new Set<string>();
  const out = {} as Record<Speaker, SpeechSynthesisVoice | null>;
  for (const s of ["pro", "con", "judge"] as Speaker[]) {
    let v: SpeechSynthesisVoice | undefined;
    for (const n of PREFS[s].names) {
      v = pool.find((x) => x.name.includes(n) && !used.has(x.voiceURI));
      if (v) break;
    }
    v ??= pool.find((x) => !used.has(x.voiceURI)) ?? pool[0];
    if (v) used.add(v.voiceURI);
    out[s] = v ?? null;
  }
  return out;
}

/** Split into sentences: Chrome silently stops utterances longer than ~15 s. */
function chunks(text: string): string[] {
  const parts = text.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) ?? [text];
  return parts.map((p) => p.trim()).filter(Boolean);
}

export function useSpeech() {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [speaking, setSpeaking] = useState<Speaker | null>(null);
  const voices = useRef<Record<Speaker, SpeechSynthesisVoice | null>>({ pro: null, con: null, judge: null });
  const token = useRef(0); // increments on cancel so stale onend callbacks are ignored

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    setSupported(true);
    const load = () => {
      voices.current = pickVoices(window.speechSynthesis.getVoices());
    };
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    try {
      if (localStorage.getItem(STORAGE_KEY) === "1") setEnabled(true);
    } catch {
      /* storage unavailable */
    }
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", load);
      window.speechSynthesis.cancel();
    };
  }, []);

  const cancel = useCallback(() => {
    token.current++;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(null);
  }, []);

  /** Speak text as a character. Resolves when finished or cancelled. */
  const speak = useCallback(
    (who: Speaker, text: string) =>
      new Promise<void>((resolve) => {
        if (!("speechSynthesis" in window)) return resolve();
        cancel();
        const my = ++token.current;
        const list = chunks(text);
        if (!list.length) return resolve();
        setSpeaking(who);
        list.forEach((part, i) => {
          const u = new SpeechSynthesisUtterance(part);
          const v = voices.current[who];
          if (v) {
            u.voice = v;
            u.lang = v.lang;
          }
          u.pitch = PREFS[who].pitch;
          u.rate = PREFS[who].rate;
          if (i === list.length - 1) {
            const done = () => {
              if (token.current === my) setSpeaking(null);
              resolve();
            };
            u.onend = done;
            u.onerror = done;
          }
          window.speechSynthesis.speak(u);
        });
      }),
    [cancel],
  );

  const toggle = useCallback(() => {
    setEnabled((on) => {
      const next = !on;
      try {
        localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        /* storage unavailable */
      }
      if (!next) cancel();
      // Safari/iOS only allow speech that starts inside a user gesture: prime it from this click.
      else if ("speechSynthesis" in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(""));
      return next;
    });
  }, [cancel]);

  const pause = useCallback(() => window.speechSynthesis?.pause(), []);
  const resume = useCallback(() => window.speechSynthesis?.resume(), []);

  return { supported, enabled, speaking, speak, cancel, toggle, pause, resume };
}
