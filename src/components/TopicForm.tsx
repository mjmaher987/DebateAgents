"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PERSONAS, type Persona } from "@/types/debate";

const PRESETS = [
  "Should companies adopt a four-day workweek?",
  "Should universities embrace AI in education?",
  "Python vs C++ for a first programming language",
  "Does pineapple belong on pizza?",
  "Startups vs big tech for a new graduate",
  "Should humanity colonize Mars?",
];

export function TopicForm() {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [proposition, setProposition] = useState("");
  const [pro, setPro] = useState<Persona>("Innovator");
  const [con, setCon] = useState<Persona>("Skeptic");
  const [stance, setStance] = useState(50);
  const [skipStance, setSkipStance] = useState(false);
  const [isPublic, setIsPublic] = useState(true);
  const [busy, setBusy] = useState<"" | "frame" | "start">("");
  const [error, setError] = useState("");

  const trimmed = topic.trim();
  const topicError = trimmed.length > 300 ? "Topic must be at most 300 characters." : "";

  async function frame() {
    setError("");
    if (trimmed.length < 3) return setError("Enter a topic of at least 3 characters.");
    setBusy("frame");
    try {
      const res = await fetch("/api/frame", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topic: trimmed }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not frame the topic.");
      setProposition(data.proposition);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not frame the topic.");
    } finally {
      setBusy("");
    }
  }

  async function start() {
    setError("");
    if (trimmed.length < 3) return setError("Enter a topic of at least 3 characters.");
    if (topicError) return setError(topicError);
    if (pro === con) return setError("Choose two different personas.");
    setBusy("start");
    try {
      const res = await fetch("/api/debates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: trimmed,
          proposition: proposition.trim() || undefined,
          proPersona: pro,
          conPersona: con,
          isPublic,
          before: skipStance ? undefined : stance,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start the debate.");
      router.push(`/debate/${data.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the debate.");
      setBusy("");
    }
  }

  return (
    <form
      className="rounded-3xl border border-white/10 bg-navy-2/80 p-5 shadow-2xl sm:p-7"
      onSubmit={(e) => {
        e.preventDefault();
        start();
      }}
    >
      <label htmlFor="topic" className="font-display text-xl font-bold">
        What should the AI agents debate?
      </label>
      <textarea
        id="topic"
        value={topic}
        onChange={(e) => {
          setTopic(e.target.value);
          setProposition("");
        }}
        maxLength={320}
        rows={2}
        placeholder="e.g. Should everyone work four days a week?"
        className="mt-2 w-full resize-none rounded-2xl border border-white/15 bg-black/30 p-3 text-base placeholder:text-white/40"
        aria-describedby="topic-help"
      />
      <div id="topic-help" className={`mt-1 text-right text-xs ${topicError ? "text-crimson" : "text-white/50"}`}>
        {trimmed.length}/300
      </div>
      <div className="mt-2 flex flex-wrap gap-2" aria-label="Quick-start topics">
        {PRESETS.map((p) => (
          <button
            type="button"
            key={p}
            onClick={() => {
              setTopic(p);
              setProposition("");
            }}
            className="rounded-full border border-white/15 px-3 py-1.5 text-xs hover:bg-white/10"
          >
            {p}
          </button>
        ))}
      </div>

      <div className="mt-5 rounded-2xl bg-black/20 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold">Proposition the agents will argue</span>
          <button type="button" onClick={frame} disabled={!!busy} className="rounded-full border border-gold/60 px-3 py-1 text-xs text-gold hover:bg-gold/10 disabled:opacity-50">
            {busy === "frame" ? "Framing…" : "Frame it with AI"}
          </button>
        </div>
        <input
          aria-label="Proposition"
          value={proposition}
          onChange={(e) => setProposition(e.target.value)}
          maxLength={400}
          placeholder={trimmed || "Your topic is used as-is unless you frame or edit it"}
          className="mt-2 w-full rounded-xl border border-white/15 bg-black/30 p-2 text-sm placeholder:text-white/40"
        />
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="text-sm">
          <span className="font-semibold text-blue">FOR (blue)</span>
          <select value={pro} onChange={(e) => setPro(e.target.value as Persona)} className="mt-1 w-full rounded-xl border border-white/15 bg-navy p-2">
            {PERSONAS.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label className="text-sm">
          <span className="font-semibold text-crimson">AGAINST (red)</span>
          <select value={con} onChange={(e) => setCon(e.target.value as Persona)} className="mt-1 w-full rounded-xl border border-white/15 bg-navy p-2">
            {PERSONAS.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
      </div>

      <fieldset className="mt-5 rounded-2xl bg-black/20 p-4">
        <legend className="px-1 text-sm font-semibold">Where do you stand now? (private, only you see it)</legend>
        <div className="flex items-center gap-3">
          <span className="text-xs text-white/60">Disagree</span>
          <input type="range" min={0} max={100} value={stance} disabled={skipStance} onChange={(e) => setStance(Number(e.target.value))} aria-label="Your current stance, 0 disagree to 100 agree" className="w-full accent-gold" />
          <span className="text-xs text-white/60">Agree</span>
          <span className="w-10 text-right font-display text-lg font-bold">{skipStance ? "–" : stance}</span>
        </div>
        <label className="mt-2 flex items-center gap-2 text-xs text-white/70">
          <input type="checkbox" checked={skipStance} onChange={(e) => setSkipStance(e.target.checked)} /> Skip
        </label>
      </fieldset>

      <label className="mt-4 flex items-start gap-2 text-xs text-white/70">
        <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="mt-0.5" />
        Make this debate public. The topic, arguments and verdict can be opened by anyone with the link and listed on Explore. Your stance always stays private.
      </label>

      {error && <p role="alert" className="mt-4 rounded-xl bg-crimson/15 p-3 text-sm text-crimson">{error}</p>}

      <button type="submit" disabled={!!busy} className="mt-5 w-full rounded-2xl bg-gold py-3 font-display text-xl font-extrabold text-navy shadow-lg hover:brightness-110 disabled:opacity-60">
        {busy === "start" ? "Setting the stage…" : "Start a Debate"}
      </button>
    </form>
  );
}
