import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { DashboardHeader, DashboardHeaderActions } from '#/components/ui'
import {
  ModelAnalysisSection,
  ModelOverviewCard,
  ModelPageSkeleton,
} from '#/components/pages/model'
import { getModelInfo } from '#/services/modelService'

export const Route = createFileRoute('/_dashboard/model')({
  component: ModelInfoPage,
})

function ModelInfoPage() {
  const getModelInfoFn = useServerFn(getModelInfo)

  const modelQuery = useQuery({
    queryKey: ['model-info'],
    queryFn: () => getModelInfoFn(),
    staleTime: 1000 * 60 * 5,
  })

  const modelData = modelQuery.data?.data

  return (
    <>
      <DashboardHeader
        title="Informasi Model"
        subtitle="Lihat informasi model machine learning yang digunakan"
        actions={
          <DashboardHeaderActions
            showCountdown={false}
            showTimeRange={false}
            onRefresh={() => modelQuery.refetch()}
            isRefreshing={modelQuery.isFetching}
          />
        }
      />

      {modelQuery.isLoading ? (
        <ModelPageSkeleton />
      ) : modelQuery.isError || !modelData ? (
        <div className="bg-white dark:bg-neutral-n800 border border-neutral-n40 dark:border-neutral-n700 rounded-xl p-10 shadow-xs flex flex-col items-center justify-center gap-3 text-center">
          <div className="size-10 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertCircle className="size-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-neutral-n900 dark:text-neutral-n100">
              Gagal memuat informasi model ML
            </p>
            <p className="text-xs text-muted-foreground max-w-md">
              {modelQuery.error instanceof Error
                ? modelQuery.error.message
                : 'Terjadi gangguan koneksi ke server API.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => modelQuery.refetch()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className="size-3.5" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          <ModelOverviewCard data={modelData} />
          <ModelAnalysisSection data={modelData} />
        </div>
      )}
    </>
  )
}
