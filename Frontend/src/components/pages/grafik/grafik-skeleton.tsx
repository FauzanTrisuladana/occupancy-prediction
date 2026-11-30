import { Skeleton } from '#/components/ui/shadcn/skeleton'

export function GrafikCardsSkeleton() {
  return (
    <div className="space-y-5">
      {[1, 2, 3, 4].map((cardIdx) => (
        <div
          key={cardIdx}
          className="bg-white dark:bg-neutral-n800 border border-neutral-n40 dark:border-neutral-n700 rounded-xl p-5 shadow-xs space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3.5 w-64" />
            </div>
            <div className="flex items-center gap-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-24" />
            </div>
          </div>

          <div className="h-64 sm:h-72 w-full pt-4">
            <Skeleton className="h-full w-full rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  )
}
