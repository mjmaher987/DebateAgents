import Link from "next/link";
import { db } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Explore debates | DebateArena", description: "Replay public AI debates saved on DebateArena." };

interface Row {
  id: string;
  proposition: string;
  pro_persona: string;
  con_persona: string;
  status: string;
  created_at: string;
}

export default async function Explore({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  let rows: Row[] = [];
  let error = "";
  try {
    let query = db()
      .from("debates")
      .select("id,proposition,pro_persona,con_persona,status,created_at")
      .eq("is_public", true)
      .order("created_at", { ascending: false })
      .limit(30);
    if (q) query = query.ilike("proposition", `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
    const res = await query;
    if (res.error) throw new Error(res.error.message);
    rows = (res.data ?? []) as Row[];
  } catch (e) {
    error = e instanceof Error ? e.message : "Could not load debates.";
  }

  return (
    <div className="space-y-5 pt-2">
      <h1 className="font-display text-4xl font-extrabold">Explore debates</h1>
      <form className="flex gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Search propositions" aria-label="Search propositions" className="w-full rounded-xl border border-white/15 bg-black/30 p-2" />
        <button className="rounded-xl bg-gold px-4 font-bold text-navy">Search</button>
      </form>
      {error && <p role="alert" className="rounded-xl bg-crimson/15 p-3 text-crimson">{error}</p>}
      {!error && rows.length === 0 && (
        <p className="rounded-2xl bg-navy-2/60 p-6 text-center text-white/60">
          No public debates {q ? "match that search" : "yet"}. <Link href="/" className="text-gold underline">Start one</Link>.
        </p>
      )}
      <ul className="grid gap-3 sm:grid-cols-2">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/debate/${r.id}`} className="block h-full rounded-2xl border border-white/10 bg-navy-2/70 p-4 hover:border-gold/60">
              <p className="font-semibold">{r.proposition}</p>
              <p className="mt-2 text-xs text-white/60">
                <span className="text-blue">{r.pro_persona}</span> vs <span className="text-crimson">{r.con_persona}</span> ·{" "}
                {r.status === "completed" ? "Finished" : r.status === "failed" ? "Interrupted" : "In progress"} ·{" "}
                {new Date(r.created_at).toLocaleDateString("en-CA")}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
