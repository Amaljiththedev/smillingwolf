import { PageSkeleton } from "@/components/loading/skeletons";

/* Shown while the first page waits, including the sign-in check WordPress does for /builder. */
export default function Loading() {
  return <PageSkeleton />;
}
