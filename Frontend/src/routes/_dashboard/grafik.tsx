import { useMemo } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { AlertCircle, BarChart3, RefreshCw } from 'lucide-react'
import { z } from 'zod'
import { DashboardHeader, DashboardHeaderActions } from '#/components/ui'
import type { TimeRangeValue } from '#/components/ui'
import { calculatePresetRange } from '#/components/ui/time-range-picker'
import {
  GrafikCardsSkeleton,
  HumidityRatioCard,
  LightCo2Card,
  OccupancyTimelineCard,
  TempHumidityCard,
} from '#/components/pages/grafik'
import { useWebSocketStatus } from '#/hooks/useOccupancyWebSocket'
import { getDashboardOverview } from '#/services/dashboardService'
import {
  getHistoryChart,
  mapHistoryRecordsToGrafikData,
} from '#/services/historyService'

const grafikSearchSchema = z.object({
  room: z.string().catch('all'),
  range: z.string().catch('today'),
  from: z.string().optional(),
  to: z.string().optional(),
  limit: z.coerce.number().int().positive().max(5000).catch(1500),
})

export const Route = createFileRoute('/_dashboard/grafik')({
  validateSearch: (search: Record<string, unknown>) => {
    return grafikSearchSchema.parse({
      ...search,
      room: (typeof search.room === 'string' && search.room) || 'all',
      range: (typeof search.range === 'string' && search.range) || 'today',
    })
  },
  component: GrafikPage,
})

function GrafikPage() {
  const navigate = useNavigate()
  const { room, range, from, to, limit } = Route.useSearch()

  const getHistoryChartFn = useServerFn(getHistoryChart)
  const getDashboardOverviewFn = useServerFn(getDashboardOverview)
  const wsState = useWebSocketStatus()

  const historyQuery = useQuery({
    queryKey: ['history-grafik', { room, range, from, to, limit }],
    queryFn: () => {
      const bounds = from && to ? { from, to } : calculatePresetRange(range)

      return getHistoryChartFn({
        data: {
          params: {
            room_id: room === 'all' ? undefined : room,
            from: bounds.from,
            to: bounds.to,
            range,
            limit,
          },
        },
      })
    },
    refetchInterval: wsState.status === 'connected' ? false : 30000,
    refetchIntervalInBackground: false,
    staleTime: 1000 * 30,
    placeholderData: (previousData) => previousData,
  })

  const overviewQuery = useQuery({
    queryKey: ['dashboard-overview'],
    queryFn: () => getDashboardOverviewFn(),
    staleTime: 1000 * 60 * 2,
  })

  const extraRooms = useMemo(() => {
    return (overviewQuery.data?.data.rooms ?? []).map((item) => item.room_id)
  }, [overviewQuery.data])

  const rawRecords = historyQuery.data?.data ?? []

  const chartData = useMemo(() => {
    return mapHistoryRecordsToGrafikData(rawRecords)
  }, [rawRecords])

  const handleRoomChange = (newRoom: string) => {
    navigate({
      to: '/grafik',
      search: (prev) => ({
        ...prev,
        room: newRoom,
        range: prev.range ?? range,
        limit: prev.limit ?? limit,
      }),
      replace: true,
    })
  }

  const handleTimeRangeChange = (val: TimeRangeValue) => {
    navigate({
      to: '/grafik',
      search: (prev) => ({
        ...prev,
        range: val.id,
        from: val.from,
        to: val.to,
        room: prev.room ?? room,
        limit: prev.limit ?? limit,
      }),
      replace: true,
    })
  }

  return (
    <>
      <DashboardHeader
        title="Grafik Sensor & Okupansi"
        subtitle="Analisis tren 5 fitur Machine Learning dan riwayat status okupansi biner per ruangan"
        actions={
          <DashboardHeaderActions
            showCountdown={wsState.status !== 'connected'}
            onRefresh={() => historyQuery.refetch()}
            isRefreshing={historyQuery.isFetching}
            lastUpdatedAt={historyQuery.dataUpdatedAt}
            showRoomPicker={true}
            selectedRoom={room}
            onRoomChange={handleRoomChange}
            extraRooms={extraRooms}
            timeRange={range}
            timeFrom={from}
            timeTo={to}
            onTimeRangeChange={handleTimeRangeChange}
          />
        }
      />

      {historyQuery.isLoading ? (
        <GrafikCardsSkeleton />
      ) : historyQuery.isError ? (
        <div className="bg-white dark:bg-neutral-n800 border border-neutral-n40 dark:border-neutral-n700 rounded-xl p-10 shadow-xs flex flex-col items-center justify-center gap-3 text-center">
          <div className="size-10 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertCircle className="size-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-neutral-n900 dark:text-neutral-n100">
              Gagal memuat data riwayat sensor
            </p>
            <p className="text-xs text-muted-foreground max-w-md">
              {historyQuery.error instanceof Error
                ? historyQuery.error.message
                : 'Terjadi gangguan koneksi ke server API.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => historyQuery.refetch()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className="size-3.5" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : rawRecords.length === 0 ? (
        <div className="bg-white dark:bg-neutral-n800 border border-neutral-n40 dark:border-neutral-n700 rounded-xl p-10 shadow-xs flex flex-col items-center justify-center gap-3 text-center">
          <div className="size-10 rounded-full bg-neutral-n20 dark:bg-neutral-n700 text-neutral-n500 dark:text-neutral-n300 flex items-center justify-center">
            <BarChart3 className="size-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-bold text-neutral-n900 dark:text-neutral-n100">
              Belum ada data riwayat grafik
            </p>
            <p className="text-xs text-muted-foreground max-w-md">
              Tidak ditemukan data sensor maupun prediksi okupansi untuk filter
              ruangan <strong>{room === 'all' ? 'Semua Ruangan' : room}</strong>{' '}
              pada rentang waktu yang dipilih.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <OccupancyTimelineCard data={chartData.occupancy} />
          <TempHumidityCard data={chartData.tempHumidity} />
          <LightCo2Card data={chartData.lightCo2} />
          <HumidityRatioCard data={chartData.humidityRatio} />
        </div>
      )}
    </>
  )
}
