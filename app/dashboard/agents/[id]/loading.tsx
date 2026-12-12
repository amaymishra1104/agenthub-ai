import { Skeleton } from "@/components/ui/skeleton";

export default function AgentPageLoading() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Skeleton className="h-12 w-12 rounded-lg" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
        </div>
        <Skeleton className="h-11 w-32" />
      </div>

      <Skeleton className="h-10 w-56" />
      <Skeleton className="h-96 rounded-xl" />
    </div>
  );
}
