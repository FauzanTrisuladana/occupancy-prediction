import { parseRoomLocation } from '#/components/ui/denah'
import type { RoomLocation } from '#/components/ui/denah'
import type { StatusLevelType } from '#/components/ui/status-level'

export type ApiOccupancyLevel = 'OCCUPIED' | 'EMPTY' | 'UNKNOWN' | 'ERROR'

export function formatApiDateTime(
  value: string | null | undefined,
): string | null {
  if (!value) return null
  const match = value.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)/)
  if (match) {
    const timePart = match[2].length === 5 ? `${match[2]}:00` : match[2]
    return `${match[1]} ${timePart}`
  }
  return value
}

export function extractApiTime(
  value: string | null | undefined,
): string | undefined {
  if (!value) return undefined
  const match = value.match(/[T ](\d{2}:\d{2}(?::\d{2})?)/)
  if (!match) return undefined
  return match[1].length === 5 ? `${match[1]}:00` : match[1]
}

export function normalizeOccupancyStatus(
  levelOrOccupancy: string | number | null | undefined,
): StatusLevelType {
  if (typeof levelOrOccupancy === 'number') {
    return levelOrOccupancy === 1 ? 'occupied' : 'empty'
  }
  const normalized = String(levelOrOccupancy ?? '')
    .trim()
    .toUpperCase()
  if (
    normalized === 'OCCUPIED' ||
    normalized === '1' ||
    normalized === 'ADA ORANG'
  ) {
    return 'occupied'
  }
  return 'empty'
}

export function resolveRoomDisplayLocation(roomId: string): RoomLocation {
  const clean = roomId.trim().toUpperCase()

  if (clean.startsWith('LAB-') || clean.startsWith('LAB_')) {
    return {
      buildingName: 'Laboratorium DTEDI',
      wingName: 'Area Praktikum',
      fullLabel: 'Laboratorium DTEDI · Area Praktikum',
    }
  }

  if ((clean.startsWith('C') || clean.startsWith('H')) && clean[1] === 'W') {
    const buildingName =
      clean[0] === 'C' ? 'Gedung Cahyono Adi' : 'Gedung Herman Yohanes'
    return {
      buildingName,
      wingName: 'Sayap Barat',
      fullLabel: `${buildingName} · Sayap Barat`,
    }
  }

  if ((clean.startsWith('C') || clean.startsWith('H')) && clean[1] === 'E') {
    const buildingName =
      clean[0] === 'C' ? 'Gedung Cahyono Adi' : 'Gedung Herman Yohanes'
    return {
      buildingName,
      wingName: 'Sayap Timur',
      fullLabel: `${buildingName} · Sayap Timur`,
    }
  }

  return parseRoomLocation(clean)
}
