"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { useSpeech } from "@/lib/voice/useSpeech";
import { ROUND_NAMES, slot, TOTAL_TURNS } from "@/lib/schedule";
import { CRITERIA, type Emotion, type PublicDebate, type Side, type Turn, type Winner } from "@/types/debate";

const EMOTION_LABEL: Record<Emotion, string> = {
  neutral: "Listening",
  angry: "Fired up",
  happy: "Delighted",
  agree: "Agreeing",
  thinking: "Thinking",
  surprised: "Surprised",
};

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export function DebateView({ initial }: { initial: PublicDebate }) {
  const [d, setD] = useState<PublicDebate>(initial);
  // How many stored turns are currently revealed on stage (replay starts from 0 for finished debates).
  const [shown, setShown] = useState(initial.status === "completed" ? 0 : initial.turns.length);
  const [paused, setPaused] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(initial.status === "failed" ? initial.last_error ?? "The last step failed." : "");
  const inflight = useRef(false);
  const voice = useSpeech();
  const spokenTurn = useRef(-1); // `shown` value whose turn was last read aloud
  const spokenVerdict = useRef(false);

  const total = d.turns.length;
  const done = d.status === "completed";
  const allShown = shown >= total;

  // Generate the next step on the server (owner only). The server's atomic claim makes repeats harmless.
  const generate = useCallback(async () => {
    if (inflight.current || !d.is_owner || done) return;
    inflight.current = true;
    setGenerating(true);
    setError("");
    try {
      const { ok, status, data } = await post(`/api/debates/${d.id}/next`, { expected: d.current_turn });
      if (data.debate) setD(data.debate);
      if (!ok && status !== 409) setError(data.error || "Generation failed.");
      if (status === 409) await new Promise((r) => setTimeout(r, 2500));
    } catch {
      setError("Network error. Your progress is saved; retry when ready.");
    } finally {
      inflight.current = false;
      setGenerating(false);
    }
  }, [d.id, d.current_turn, d.is_owner, done]);

  // Auto-play: reveal stored turns one by one, then generate more if this viewer owns the debate.
  // With voice on, the next turn waits until the current one has been read aloud. Generation of the
  // next turn still starts right away, so it is usually ready by the time speech ends.
  useEffect(() => {
    if (paused || error) return;
    if (!allShown) {
      if (voice.enabled && voice.speaking) return;
      const delay = shown === 0 ? 400 : voice.enabled ? 700 : 2600;
      const t = setTimeout(() => setShown((s) => s + 1), delay);
      return () => clearTimeout(t);
    }
    if (!done && d.is_owner && !generating) generate();
  }, [paused, error, allShown, shown, done, d.is_owner, generating, generate, voice.enabled, voice.speaking]);

  // Voice: read each newly revealed turn aloud (opt-in only; never autoplays).
  useEffect(() => {
    if (!voice.enabled || paused || shown === 0 || spokenTurn.current === shown) return;
    const t = d.turns[shown - 1];
    if (!t) return;
    spokenTurn.current = shown;
    voice.speak(t.speaker, t.concession ? `${t.argument} I'll concede this: ${t.concession}` : t.argument);
  }, [voice, paused, shown, d.turns]);

  // Pause/resume speech together with playback (only when the paused flag actually changes).
  const { enabled: voiceOn, pause: pauseVoice, resume: resumeVoice } = voice;
  useEffect(() => {
    if (!voiceOn) return;
    if (paused) pauseVoice();
    else resumeVoice();
  }, [paused, voiceOn, pauseVoice, resumeVoice]);

  // Non-owners watching a live debate: poll for new turns.
  useEffect(() => {
    if (done || d.is_owner) return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/debates/${d.id}`, { cache: "no-store" });
      if (res.ok) setD(await res.json());
    }, 5000);
    return () => clearInterval(t);
  }, [d.id, d.is_owner, done]);

  const visible = d.turns.slice(0, shown);
  const current: Turn | undefined = visible[visible.length - 1];
  const lastBy = (s: Side) => [...visible].reverse().find((t) => t.speaker === s);
  const emotionFor = (s: Side): Emotion => {
    if (!current) return "neutral";
    if (current.speaker === s) return current.emotion;
    return generating || current.speaker !== s ? "thinking" : "neutral";
  };
  const nextSlot = d.current_turn < TOTAL_TURNS ? slot(d.current_turn) : null;
  const roundNow = current?.round ?? 1;
  const showVerdict = done && allShown && d.verdict;
  const heat = current?.heat ?? null;

  // Voice: the judge reads the verdict once it is shown.
  useEffect(() => {
    if (!voice.enabled || !showVerdict || !d.verdict || spokenVerdict.current) return;
    if (voice.speaking) return; // let the final turn finish first
    spokenVerdict.current = true;
    const v = d.verdict;
    const result = v.winner === "tie" ? "It's a tie." : `${v.winner === "pro" ? "The for side" : "The against side"} wins on points.`;
    voice.speak("judge", `${result} ${v.summary}`);
  }, [voice, showVerdict, d.verdict]);

  function replay() {
    voice.cancel();
    spokenTurn.current = -1;
    spokenVerdict.current = false;
    setShown(0);
    setPaused(false);
  }

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-white/10 bg-navy-2/70 p-4 sm:p-6">
        <p className="text-xs tracking-widest text-white/50 uppercase">Proposition</p>
        <h1 className="font-display text-2xl leading-tight font-extrabold sm:text-3xl">{d.proposition}</h1>
        {d.topic !== d.proposition && <p className="mt-1 text-sm text-white/60">Asked: {d.topic}</p>}
        <ol className="mt-4 grid grid-cols-3 gap-2" aria-label="Rounds">
          {ROUND_NAMES.map((name, i) => {
            const r = i + 1;
            const state = showVerdict || r < roundNow ? "done" : r === roundNow && current ? "now" : "todo";
            return (
              <li
                key={name}
                aria-current={state === "now" ? "step" : undefined}
                className={`rounded-xl border px-2 py-2 text-center text-xs font-bold sm:text-sm ${
                  state === "now" ? "border-gold bg-gold/15 text-gold" : state === "done" ? "border-white/20 bg-white/10" : "border-white/10 text-white/40"
                }`}
              >
                Round {r}: {name} {state === "done" && "✓"}
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-label="Debate stage" className="relative grid grid-cols-2 gap-3 sm:gap-6">
        {(["pro", "con"] as const).map((side) => {
          const t = lastBy(side);
          const active = current?.speaker === side;
          const emo = emotionFor(side);
          const color = side === "pro" ? "blue" : "crimson";
          return (
            <div
              key={side}
              className={`relative flex flex-col rounded-3xl border-4 p-3 transition-colors sm:p-5 ${
                active ? (side === "pro" ? "border-blue bg-blue/10" : "border-crimson bg-crimson/10") : "border-white/10 bg-navy-2/60"
              }`}
            >
              <div className={`flex items-center justify-between gap-2 ${side === "con" ? "flex-row-reverse" : ""}`}>
                <div className={side === "con" ? "text-right" : ""}>
                  <p className={`font-display text-lg font-extrabold text-${color} sm:text-xl`}>{side === "pro" ? "FOR" : "AGAINST"}</p>
                  <p className="text-xs text-white/60">{side === "pro" ? d.pro_persona : d.con_persona}</p>
                </div>
                {active && (
                  <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-extrabold text-navy uppercase sm:text-xs">
                    {voice.speaking === side ? "🔊 Speaking" : "Speaking"}
                  </span>
                )}
              </div>
              <div className="relative mx-auto mt-2 aspect-square w-full max-w-[220px]">
                <div
                  key={`${side}-${shown}-${emo}`}
                  className={`h-full w-full ${active ? "anim-bob" : ""} ${active && emo === "angry" ? "anim-angry" : ""} ${active && emo === "agree" ? "anim-agree" : ""}`}
                  style={{ transform: side === "con" ? "scaleX(-1)" : undefined }}
                >
                  <Avatar who={side === "pro" ? "blue" : "red"} emotion={emo} />
                </div>
                {active && emo === "happy" && <span aria-hidden className="anim-pop absolute top-2 right-4 text-2xl">✨</span>}
                {active && emo === "angry" && <span aria-hidden className="anim-pop absolute top-0 left-1/2 text-2xl">💨</span>}
              </div>
              <p className="mt-1 text-center text-xs text-white/60">
                Mood: <span className="font-semibold text-white/80">{EMOTION_LABEL[emo]}</span>
              </p>
              <div aria-live={active ? "polite" : "off"} className="mt-3 min-h-24">
                {t ? (
                  <div key={t.sequence} className="anim-fade rounded-2xl bg-off p-3 text-sm leading-relaxed text-navy shadow sm:text-base">
                    <p className="mb-1 text-[10px] font-bold tracking-wider text-navy/50 uppercase">{ROUND_NAMES[t.round - 1]}</p>
                    {t.argument}
                    {t.concession && (
                      <p className="mt-2 rounded-lg bg-gold/30 px-2 py-1 text-xs">
                        <strong>Concedes:</strong> {t.concession}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-center text-xs text-white/40">Waiting to speak…</p>
                )}
              </div>
            </div>
          );
        })}
        <div aria-hidden className="pointer-events-none absolute top-24 left-1/2 -translate-x-1/2 font-display text-3xl font-extrabold text-gold drop-shadow sm:top-32 sm:text-5xl">
          VS
        </div>
      </section>

      {heat != null && (
        <div className="mx-auto max-w-md">
          <div className="flex justify-between text-xs text-white/60">
            <span>Heat meter (illustrative, from the speaker&apos;s acting cue)</span>
            <span>{heat}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-white/10">
            <div className="h-2 rounded-full bg-gradient-to-r from-gold to-crimson transition-all" style={{ width: `${heat}%` }} />
          </div>
        </div>
      )}

      <section className="flex flex-wrap items-center justify-center gap-2" aria-label="Controls">
        {!allShown || (!done && d.is_owner) ? (
          <button onClick={() => setPaused((p) => !p)} className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold hover:bg-white/10">
            {paused ? "Resume" : "Pause"}
          </button>
        ) : null}
        {!allShown && (
          <button onClick={() => { voice.cancel(); setShown((s) => Math.min(total, s + 1)); }} className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold hover:bg-white/10">
            Next Turn
          </button>
        )}
        {allShown && !done && d.is_owner && paused && (
          <button onClick={generate} disabled={generating} className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-50">
            Next Turn
          </button>
        )}
        {done && allShown && (
          <button onClick={replay} className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold hover:bg-white/10">
            Replay
          </button>
        )}
        {voice.supported && (
          <button
            onClick={voice.toggle}
            aria-pressed={voice.enabled}
            className={`rounded-full border px-4 py-2 text-sm font-semibold ${voice.enabled ? "border-gold bg-gold/15 text-gold" : "border-white/20 hover:bg-white/10"}`}
          >
            {voice.enabled ? "🔊 Voice on" : "🔇 Voice off"}
          </button>
        )}
        <CopyLink />
      </section>

      {generating && (
        <p role="status" className="text-center text-sm text-gold">
          {nextSlot
            ? `${nextSlot.speaker === "pro" ? "FOR" : "AGAINST"} is preparing the ${ROUND_NAMES[nextSlot.round - 1].toLowerCase()} (turn ${d.current_turn + 1} of 6)…`
            : "The judge is reviewing all six turns…"}
        </p>
      )}
      {!done && !d.is_owner && <p className="text-center text-sm text-white/60">This debate is still in progress. New turns appear as they are saved.</p>}
      {error && (
        <div role="alert" className="mx-auto max-w-xl rounded-2xl bg-crimson/15 p-4 text-center text-sm text-crimson">
          <p>{error}</p>
          {d.is_owner && (
            <button onClick={() => { setError(""); setPaused(false); }} className="mt-2 rounded-full bg-crimson px-4 py-1.5 font-semibold text-white">
              Retry
            </button>
          )}
        </div>
      )}

      <JudgeSection d={d} showVerdict={!!showVerdict} judging={generating && !nextSlot} talking={voice.speaking === "judge"} />
      {showVerdict && <StanceSection d={d} />}
      {showVerdict && <VoteSection d={d} />}

      {visible.length > 0 && (
        <details className="rounded-3xl border border-white/10 bg-navy-2/60 p-4">
          <summary className="cursor-pointer font-display text-lg font-bold">Full transcript</summary>
          <ol className="mt-3 space-y-3 text-sm">
            {visible.map((t) => (
              <li key={t.sequence} className={`border-l-4 pl-3 ${t.speaker === "pro" ? "border-blue" : "border-crimson"}`}>
                <p className="text-xs text-white/50">
                  {ROUND_NAMES[t.round - 1]} · {t.speaker === "pro" ? `FOR (${d.pro_persona})` : `AGAINST (${d.con_persona})`} · {EMOTION_LABEL[t.emotion]}
                  {t.model && <> · {t.model}</>}
                </p>
                <p>{t.argument}</p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

function CopyLink() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          /* clipboard unavailable */
        }
      }}
      className="rounded-full bg-gold px-4 py-2 text-sm font-bold text-navy hover:brightness-110"
    >
      {copied ? "Copied!" : "Copy Link"}
    </button>
  );
}

function JudgeSection({ d, showVerdict, judging, talking }: { d: PublicDebate; showVerdict: boolean; judging: boolean; talking: boolean }) {
  const v = d.verdict;
  const emo: Emotion = showVerdict ? "happy" : judging ? "thinking" : "neutral";
  return (
    <section aria-label="Judge" className="rounded-3xl border border-gold/30 bg-navy-2/80 p-4 sm:p-6">
      <div className="flex items-center gap-4">
        <div className={`h-20 w-20 shrink-0 sm:h-24 sm:w-24 ${talking ? "anim-bob" : ""}`}><Avatar who="judge" emotion={emo} /></div>
        <div>
          <p className="font-display text-xl font-extrabold text-gold">Judge Bot</p>
          <p className="text-sm text-white/70">
            {talking ? "🔊 Reading the verdict…" : showVerdict ? "Here is my assessment." : judging ? "Reviewing every argument…" : "I'll score both sides after all three rounds."}
          </p>
        </div>
      </div>
      {showVerdict && v && (
        <div className="anim-fade mt-4 space-y-4">
          <p className="text-center font-display text-2xl font-extrabold">
            {v.winner === "tie" ? "It's a tie" : v.winner === "pro" ? <span className="text-blue">FOR wins on points</span> : <span className="text-crimson">AGAINST wins on points</span>}
          </p>
          <div className="overflow-x-auto">
            <table className="mx-auto w-full max-w-lg text-sm">
              <caption className="pb-2 text-xs text-white/50">Scores 0–10 · AI assessment, not a verified fact check</caption>
              <thead>
                <tr className="text-white/60">
                  <th className="text-left font-normal">Criterion</th>
                  <th className="text-blue">FOR</th>
                  <th className="text-crimson">AGAINST</th>
                </tr>
              </thead>
              <tbody>
                {CRITERIA.map((c) => (
                  <tr key={c} className="border-t border-white/10">
                    <td className="py-1 capitalize">{c}</td>
                    <td className="text-center">{v.score_pro[c]}</td>
                    <td className="text-center">{v.score_con[c]}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-white/30 font-bold">
                  <td className="py-1">Average</td>
                  <td className="text-center">{v.mean_pro.toFixed(1)}</td>
                  <td className="text-center">{v.mean_con.toFixed(1)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="leading-relaxed text-white/85">{v.summary}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {v.strongest_pro && <Card title="Strongest FOR point" tone="blue">{v.strongest_pro}</Card>}
            {v.strongest_con && <Card title="Strongest AGAINST point" tone="crimson">{v.strongest_con}</Card>}
            {v.agreements.length > 0 && <Card title="Where they agree" tone="gold"><List items={v.agreements} /></Card>}
            {v.uncertainties.length > 0 && <Card title="Unresolved & uncertain" tone="gold"><List items={v.uncertainties} /></Card>}
          </div>
          <p className="text-center text-xs text-white/50">
            Winner computed from average scores (difference under 0.3 = tie). Evidence was not independently verified.
            {v.model && <> Judged by {v.model}.</>}
          </p>
        </div>
      )}
    </section>
  );
}

function Card({ title, tone, children }: { title: string; tone: "blue" | "crimson" | "gold"; children: React.ReactNode }) {
  const border = tone === "blue" ? "border-blue/50" : tone === "crimson" ? "border-crimson/50" : "border-gold/40";
  return (
    <div className={`rounded-2xl border ${border} bg-black/20 p-3 text-sm`}>
      <p className="mb-1 text-xs font-bold tracking-wide text-white/60 uppercase">{title}</p>
      {children}
    </div>
  );
}

function List({ items }: { items: string[] }) {
  return <ul className="list-disc space-y-1 pl-4">{items.map((i, k) => <li key={k}>{i}</li>)}</ul>;
}

function StanceSection({ d }: { d: PublicDebate }) {
  const [before, setBefore] = useState<number | null>(d.my_stance?.before ?? null);
  const [after, setAfter] = useState<number>(d.my_stance?.after ?? d.my_stance?.before ?? 50);
  const [saved, setSaved] = useState<number | null>(d.my_stance?.after ?? null);
  const [beforeInput, setBeforeInput] = useState(50);
  const [err, setErr] = useState("");

  async function save(body: { before?: number; after?: number }) {
    setErr("");
    const { ok, data } = await post(`/api/debates/${d.id}/stance`, body);
    if (!ok) return setErr(data.error || "Could not save.");
    setBefore(data.before);
    setSaved(data.after);
  }

  const shift = before != null && saved != null ? saved - before : null;

  return (
    <section aria-label="Your opinion" className="rounded-3xl border border-white/10 bg-navy-2/70 p-4 sm:p-6">
      <h2 className="font-display text-2xl font-extrabold">Did the debate change your mind?</h2>
      <p className="text-xs text-white/50">Private: your stance is never shown to others.</p>
      {before == null && (
        <div className="mt-3 rounded-2xl bg-black/20 p-3 text-sm">
          <p>You skipped the starting stance, so no shift can be measured. You can still record a baseline from memory:</p>
          <div className="mt-2 flex items-center gap-3">
            <input type="range" min={0} max={100} value={beforeInput} onChange={(e) => setBeforeInput(Number(e.target.value))} className="w-full accent-gold" aria-label="Stance before the debate" />
            <span className="w-8 font-bold">{beforeInput}</span>
            <button onClick={() => save({ before: beforeInput })} className="rounded-full border border-white/20 px-3 py-1 text-xs">Save</button>
          </div>
        </div>
      )}
      <div className="mt-4 flex items-center gap-3">
        <span className="text-xs text-white/60">Disagree</span>
        <input type="range" min={0} max={100} value={after} onChange={(e) => setAfter(Number(e.target.value))} className="w-full accent-gold" aria-label="Your stance now, 0 disagree to 100 agree" />
        <span className="text-xs text-white/60">Agree</span>
        <span className="w-10 text-right font-display text-xl font-bold">{after}</span>
      </div>
      <button onClick={() => save({ after })} className="mt-3 rounded-full bg-gold px-5 py-2 text-sm font-bold text-navy">Save my stance</button>
      {err && <p role="alert" className="mt-2 text-sm text-crimson">{err}</p>}
      {shift != null && (
        <p className="mt-4 rounded-2xl bg-black/20 p-3" role="status">
          Before <strong>{before}</strong> → after <strong>{saved}</strong>:{" "}
          <strong className={shift === 0 ? "" : shift > 0 ? "text-blue" : "text-crimson"}>
            {shift > 0 ? "+" : ""}
            {shift} percentage points
          </strong>{" "}
          ({Math.abs(shift)} pp absolute change{shift === 0 ? ", no change" : shift > 0 ? ", toward agreeing" : ", toward disagreeing"}). A shift reflects persuasion, not truth.
        </p>
      )}
    </section>
  );
}

function VoteSection({ d }: { d: PublicDebate }) {
  const [votes, setVotes] = useState(d.votes);
  const [mine, setMine] = useState<Winner | null>(d.my_vote);
  const [err, setErr] = useState("");
  const total = votes.pro + votes.con + votes.tie;

  async function vote(choice: Winner) {
    setErr("");
    const { ok, data } = await post(`/api/debates/${d.id}/vote`, { choice });
    if (!ok) return setErr(data.error || "Could not vote.");
    setVotes(data.votes);
    setMine(data.my_vote);
  }

  return (
    <section aria-label="Audience poll" className="rounded-3xl border border-white/10 bg-navy-2/70 p-4 sm:p-6">
      <h2 className="font-display text-xl font-extrabold">Audience poll: who argued better?</h2>
      <p className="text-xs text-white/50">One vote per visitor; you can change it. Real totals only. Separate from your private stance.</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {(["pro", "tie", "con"] as const).map((c) => {
          const n = votes[c];
          const pct = total ? Math.round((n / total) * 100) : 0;
          return (
            <button
              key={c}
              onClick={() => vote(c)}
              aria-pressed={mine === c}
              className={`rounded-2xl border-2 p-3 text-center ${mine === c ? "border-gold bg-gold/10" : "border-white/15 hover:bg-white/5"}`}
            >
              <span className={`block font-display text-lg font-extrabold ${c === "pro" ? "text-blue" : c === "con" ? "text-crimson" : ""}`}>
                {c === "pro" ? "FOR" : c === "con" ? "AGAINST" : "Tie"}
              </span>
              <span className="text-xs text-white/70">{total ? `${n} (${pct}%)` : "0"}</span>
            </button>
          );
        })}
      </div>
      {total === 0 && <p className="mt-2 text-center text-xs text-white/50">No votes yet. Be the first.</p>}
      {err && <p role="alert" className="mt-2 text-sm text-crimson">{err}</p>}
    </section>
  );
}
