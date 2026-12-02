import { cn } from "@/lib/utils";

/*
  Placeholder screens shown while a page waits on WordPress (loading.tsx files):
  the first load of the app, and public consultation pages. Builder screens have
  none on purpose: switching tabs keeps the current screen until the next is ready.
  Grey shapes in the layout of the real screen, so nothing jumps when it arrives.
  Server components with no data: they render instantly.
*/

/** One grey block. Pulses unless the visitor prefers reduced motion. */
export function Bone({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("block rounded-sw bg-ink/[0.07] motion-safe:animate-pulse", className)} />;
}

/** Wraps a placeholder screen and tells screen readers what is happening. */
export function LoadingScreen({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** A public consultation page: hero, then text and image blocks. */
export function PublicPageSkeleton() {
  return (
    <LoadingScreen label="Loading the page" className="min-h-svh w-full bg-white">
      <Bone className="h-[60svh] w-full rounded-none" />
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-6 py-12">
        <Bone className="h-8 w-2/3" />
        <Bone className="h-3 w-full" />
        <Bone className="h-3 w-11/12" />
        <Bone className="h-3 w-4/5" />
        <Bone className="mt-6 h-72 w-full" />
      </div>
    </LoadingScreen>
  );
}

/** Anything else (sign-in check, first load): a quiet centred placeholder. */
export function PageSkeleton() {
  return (
    <LoadingScreen label="Loading" className="flex min-h-svh flex-1 items-center justify-center bg-white p-8">
      <div className="flex w-full max-w-sm flex-col gap-3">
        <Bone className="h-6 w-1/2" />
        <Bone className="h-3 w-full" />
        <Bone className="h-3 w-5/6" />
        <Bone className="mt-3 h-10 w-full" />
      </div>
    </LoadingScreen>
  );
}
