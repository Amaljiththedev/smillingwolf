/* Shown in place of a results screen when WordPress cannot be reached. */
export function WordPressNotice({ message }: { message: string }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <span className="inline-flex h-8 items-center rounded-lg bg-paper px-3 text-[0.8rem] text-ink">Results unavailable</span>
      <h1 className="mt-5 text-balance text-[clamp(2.2rem,4vw,3rem)] leading-[1.02] text-ink">
        We could not load this scheme&apos;s results
      </h1>
      <p role="alert" className="mt-4 text-[1rem] leading-[1.6] text-ink/60">
        {message}
      </p>
    </div>
  );
}
