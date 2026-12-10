import { Avatar } from "@/components/Avatar";
import { TopicForm } from "@/components/TopicForm";

export default function Home() {
  return (
    <div className="grid items-start gap-8 pt-4 lg:grid-cols-[1fr_1.1fr]">
      <section className="lg:sticky lg:top-6">
        <h1 className="font-display text-5xl leading-[1.05] font-extrabold sm:text-6xl">
          One Question.<br />
          <span className="text-blue">Multiple Minds.</span><br />
          <span className="text-crimson">Better Decisions.</span>
        </h1>
        <p className="mt-4 max-w-md text-white/75">
          Two AI agents take opposite sides and argue for three rounds (opening, rebuttal, final defense). A neutral AI judge scores them. You record where you stood before and after.
        </p>
        <div className="mt-6 flex items-end justify-center gap-2 sm:justify-start" aria-hidden="true">
          <div className="h-32 w-32 sm:h-40 sm:w-40"><Avatar who="blue" emotion="happy" /></div>
          <div className="mb-10 font-display text-4xl font-extrabold text-gold">VS</div>
          <div className="h-32 w-32 sm:h-40 sm:w-40"><Avatar who="red" emotion="angry" /></div>
        </div>
        <p className="mt-2 text-xs text-white/50">Don&apos;t just ask AI. Make AI debate.</p>
      </section>
      <TopicForm />
    </div>
  );
}
