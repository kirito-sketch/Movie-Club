import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/config";
import { Screen } from "@/components/ui";
import { Scribble } from "@/components/ui/hand";
import { HowItWorks, WaysIn } from "@/components/home/how-it-works";

export const metadata: Metadata = { title: "How it works" };

/** The whole idea, any time (D91): the five steps and which way in is yours. */
export default function Page() {
  return (
    <Screen wide>
      <Link href="/" className="link self-start">
        Back to {APP_NAME}
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-[clamp(2.8rem,9vw,5rem)] uppercase leading-[0.9]">How it works</h1>
        <Scribble className="w-60 text-marker" />
      </div>
      <p className="max-w-2xl font-serif text-2xl leading-snug">
        {APP_NAME} is a private film club for you and your friends. One film a week, chosen by each of you in turn.
      </p>
      <HowItWorks className="lg:grid-cols-3" />
      <section className="flex flex-col gap-4 border-t-2 border-dashed border-text/40 pt-6" aria-labelledby="ways-in">
        <h2 id="ways-in" className="font-display text-3xl uppercase leading-none">
          Getting in
        </h2>
        <WaysIn />
      </section>
      <section className="flex flex-col gap-2" aria-labelledby="good-to-know">
        <h2 id="good-to-know" className="font-display text-3xl uppercase leading-none">
          Good to know
        </h2>
        <ul className="flex max-w-2xl list-disc flex-col gap-2 pl-5">
          <li>If it&rsquo;s your turn and nothing grabs you, pass your turn to the next person from Home.</li>
          <li>Admins can choose for someone, skip a week, and change when the week starts in Settings.</li>
          <li>Earlier films stay open under Still to watch, so you can catch up and rate them later.</li>
          <li>Stars show straight away. Thoughts and the discussion open once you mark the film watched, so nobody spoils it.</li>
          <li>Add {APP_NAME} to your home screen to open it like an app.</li>
        </ul>
      </section>
    </Screen>
  );
}
