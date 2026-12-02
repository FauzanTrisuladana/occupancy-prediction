import { createServerFn } from '@tanstack/react-start'
import type { StatusLevelType } from '#/components/ui/status-level'
import type {
  GrafikAnalyticsData,
  HumidityRatioDataPoint,
  LightCo2DataPoint,
  OccupancyDataPoint,
  TempHumidityDataPoint,
} from '#/components/pages/grafik/grafik-data'
import type { ApiOccupancyLevel } from './roomUtils'
import { formatApiDateTime, normalizeOccupancyStatus } from './roomUtils'
import { api } from './api'
import { handleApiError } from './errorService'

export type GetHistoryParams = {
  room_id?: string
  start?: string
  end?: string
  from?: string
  to?: string
  start_date?: string
  end_date?: string
  start_time?: string
  end_time?: string
  date?: string
  range?: string
  timeframe?: string
  limit?: number
  max_points?: number
}

export type HistoryChartRecord = {
  ts: string
  room_id: string | null
  temperature: number
  humidity: number
  light: number
  co2: number
  humidity_ratio: number
  occupancy: number
  occupancy_rate?: number
  occupied_samples?: number
  total_samples?: number
  occupied_rooms_count?: number
  total_rooms_count?: number
  level?: ApiOccupancyLevel
  status_label?: string
  confidence?: number
}

export type HistoryAggregationMeta = {
  mode: 'raw' | 'cycle_avg' | 'tiered_avg' | 'empty'
  bucket_seconds: number
  bucket_label: string
  point_count: number
  raw_count: number
  max_points: number
}

export type HistoryChartResponse = {
  success: boolean
  message: string
  filter?: {
    room_id?: string
    from?: string | null
    to?: string | null
    range?: string | null
  }
  aggregation?: HistoryAggregationMeta
  data: Array<HistoryChartRecord>
}

export function sortHistoryRecordsChronologically(
  records: Array<HistoryChartRecord>,
): Array<HistoryChartRecord> {
  return [...records].sort((a, b) => {
    const tsA = formatApiDateTime(a.ts) ?? a.ts
    const tsB = formatApiDateTime(b.ts) ?? b.ts
    return tsA.localeCompare(tsB)
  })
}

export function normalizeHistoryDateParam(
  value: string | undefined,
  isEnd = false,
): string | undefined {
  if (!value) return undefined
  const normalized = value.trim().replace('T', ' ')
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(normalized)) {
    return `${normalized}:${isEnd ? '59' : '00'}`
  }
  return normalized
}

function formatChartTimeLabels(
  records: Array<HistoryChartRecord>,
): Array<string> {
  const parsed = records.map((item) => {
    const match = item.ts.match(
      /^(\d{4})-(\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?/,
    )
    if (!match) {
      return {
        year: '',
        date: item.ts,
        monthDay: item.ts,
        hm: item.ts,
        hms: item.ts,
      }
    }
    const sec = match[4] || '00'
    return {
      year: match[1],
      date: `${match[1]}-${match[2]}`,
      monthDay: match[2],
      hm: match[3],
      hms: `${match[3]}:${sec}`,
    }
  })

  const uniqueYears = new Set(parsed.map((p) => p.year).filter(Boolean))
  const uniqueDates = new Set(parsed.map((p) => p.date))
  const isMultiDay = uniqueDates.size > 1
  const isDaily =
    isMultiDay && parsed.every((p) => p.hm === '00:00' && p.hms === '00:00:00')

  if (isDaily) {
    return parsed.map((p) => (uniqueYears.size > 1 ? p.date : p.monthDay))
  }

  const shortLabels = parsed.map((p) =>
    isMultiDay ? `${p.monthDay} ${p.hm}` : p.hm,
  )
  const longLabels = parsed.map((p) =>
    isMultiDay ? `${p.monthDay} ${p.hms}` : p.hms,
  )
  const shouldShowSeconds = new Set(longLabels).size > new Set(shortLabels).size

  return shouldShowSeconds ? longLabels : shortLabels
}

export function mapHistoryRecordsToGrafikData(
  records: Array<HistoryChartRecord>,
): GrafikAnalyticsData {
  const sortedRecords = sortHistoryRecordsChronologically(records)
  const labels = formatChartTimeLabels(sortedRecords)

  const tempHumidity: Array<TempHumidityDataPoint> = []
  const lightCo2: Array<LightCo2DataPoint> = []
  const humidityRatio: Array<HumidityRatioDataPoint> = []
  const occupancy: Array<OccupancyDataPoint> = []

  sortedRecords.forEach((record, index) => {
    const pointKey = String(index)
    const time = labels[index] ?? record.ts
    const fullTime = formatApiDateTime(record.ts) ?? record.ts

    const temperature = Number(record.temperature)
    const humidity = Number(record.humidity)
    const light = Number(record.light)
    const co2 = Number(record.co2)
    const hr = Number(record.humidity_ratio)
    const occNum: 0 | 1 =
      Number(record.occupancy) === 1 ||
      record.level?.toUpperCase() === 'OCCUPIED'
        ? 1
        : 0
    const status: StatusLevelType = normalizeOccupancyStatus(occNum)
    const confidence = Number(record.confidence ?? 100)

    tempHumidity.push({
      pointKey,
      time,
      fullTime,
      temperature: Number.isFinite(temperature) ? temperature : 0,
      humidity: Number.isFinite(humidity) ? humidity : 0,
    })

    lightCo2.push({
      pointKey,
      time,
      fullTime,
      light: Number.isFinite(light) ? light : 0,
      co2: Number.isFinite(co2) ? co2 : 0,
    })

    humidityRatio.push({
      pointKey,
      time,
      fullTime,
      humidityRatio: Number.isFinite(hr) ? hr : 0,
    })

    occupancy.push({
      pointKey,
      time,
      fullTime,
      occupancyValue: occNum,
      status,
      statusLabel: occNum === 1 ? 'Ada Orang' : 'Tidak Ada Orang',
      confidence: Number.isFinite(confidence) ? confidence : 0,
      occupancyRate:
        record.occupancy_rate !== undefined
          ? Number(record.occupancy_rate)
          : undefined,
      occupiedSamples:
        record.occupied_samples !== undefined
          ? Number(record.occupied_samples)
          : undefined,
      totalSamples:
        record.total_samples !== undefined
          ? Number(record.total_samples)
          : undefined,
      occupiedRoomsCount: record.occupied_rooms_count,
      totalRoomsCount: record.total_rooms_count,
      temperature: Number.isFinite(temperature) ? temperature : 0,
      humidity: Number.isFinite(humidity) ? humidity : 0,
      light: Number.isFinite(light) ? light : 0,
      co2: Number.isFinite(co2) ? co2 : 0,
      humidityRatio: Number.isFinite(hr) ? hr : 0,
    })
  })

  return {
    tempHumidity,
    lightCo2,
    humidityRatio,
    occupancy,
  }
}

export const getHistoryChart = createServerFn({ method: 'GET' })
  .validator((data: { params?: GetHistoryParams } | undefined) => data)
  .handler(async ({ data }) => {
    try {
      const rawParams = data?.params
      const startVal = normalizeHistoryDateParam(
        rawParams?.start_date ??
          rawParams?.from ??
          rawParams?.start_time ??
          rawParams?.start,
        false,
      )
      const endVal = normalizeHistoryDateParam(
        rawParams?.end_date ??
          rawParams?.to ??
          rawParams?.end_time ??
          rawParams?.end,
        true,
      )

      const response = await api.get<HistoryChartResponse>('/v1/grafik', {
        params: rawParams
          ? {
              room_id:
                rawParams.room_id && rawParams.room_id !== 'all'
                  ? rawParams.room_id
                  : undefined,
              start_date: startVal,
              end_date: endVal,
              from: startVal,
              to: endVal,
              date: rawParams.date,
              range: rawParams.range ?? rawParams.timeframe,
              limit: rawParams.limit,
              max_points: rawParams.max_points ?? 50,
            }
          : { max_points: 50 },
      })
      return {
        ...response.data,
        data: sortHistoryRecordsChronologically(response.data.data),
      }
    } catch (error) {
      return handleApiError(error)
    }
  })
