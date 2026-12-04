"use client";

/** Calm empty states for tabs whose content arrives in later phases. */
export function EmptyTab({ title, body }: { title: string; body: string }) {
  return (
    <main className="flex flex-col gap-3 px-5 py-10 lg:px-10">
      <h1 className="font-serif text-4xl">{title}</h1>
      <p className="max-w-prose text-muted">{body}</p>
    </main>
  );
}
