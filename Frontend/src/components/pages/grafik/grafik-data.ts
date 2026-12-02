import type { StatusLevelType } from '#/components/ui/status-level'

export interface TempHumidityDataPoint {
  pointKey?: string
  time: string
  fullTime?: string
  temperature: number
  humidity: number
}

export interface LightCo2DataPoint {
  pointKey?: string
  time: string
  fullTime?: string
  light: number
  co2: number
}

export interface HumidityRatioDataPoint {
  pointKey?: string
  time: string
  fullTime?: string
  humidityRatio: number
}

export interface OccupancyDataPoint {
  pointKey?: string
  time: string
  fullTime?: string
  occupancyValue: 0 | 1
  status: StatusLevelType
  statusLabel: string
  confidence: number
  occupancyRate?: number
  occupiedSamples?: number
  totalSamples?: number
  occupiedRoomsCount?: number
  totalRoomsCount?: number
  temperature: number
  humidity: number
  light: number
  co2: number
  humidityRatio: number
}

export interface GrafikAnalyticsData {
  tempHumidity: TempHumidityDataPoint[]
  lightCo2: LightCo2DataPoint[]
  humidityRatio: HumidityRatioDataPoint[]
  occupancy: OccupancyDataPoint[]
}

export function getOccupancyColor(status: StatusLevelType): string {
  return status === 'occupied' ? '#1166d8' : '#16a34a'
}

export function getOccupancyLabel(status: StatusLevelType): string {
  return status === 'occupied' ? 'Ada Orang' : 'Tidak Ada Orang'
}
