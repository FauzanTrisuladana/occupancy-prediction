import * as React from 'react'
import { X } from 'lucide-react'
import { cn } from '#/lib/utils'
import { StatusLevel } from './status-level'
import type { StatusLevelType } from './status-level'
import { MetricCard } from './metric-card'
import type { MetricColor, MetricTrendInput } from './metric-card'

export interface MetricItem {
  label: string
  value: string | number
  unit: string
  color?: MetricColor
  trend?: MetricTrendInput
}

export interface MetricsGridProps extends React.HTMLAttributes<HTMLDivElement> {
  roomName?: string
  statusLevel?: StatusLevelType
  isLive?: boolean
  updatedAt?: string
  metrics?: MetricItem[]
  confidence?: string
  onClose?: () => void
}

export const defaultMetrics: MetricItem[] = []

export function MetricsGrid({
  roomName = '-',
  statusLevel = 'empty',
  isLive = true,
  updatedAt = '-',
  metrics = defaultMetrics,
  confidence,
  onClose,
  className,
  ...props
}: MetricsGridProps) {
  return (
    <div
      className={cn(
        'w-full max-w-md bg-white dark:bg-neutral-n800 border border-neutral-n40 dark:border-neutral-n700 rounded-2xl p-5 shadow-md space-y-4 font-sans select-none',
        className,
      )}
      {...props}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h3 className="font-sans font-bold text-xl text-neutral-n900 dark:text-neutral-n10 tracking-tight">
            {roomName}
          </h3>
          <StatusLevel status={statusLevel} size="sm" showDot />
        </div>

        <div className="flex items-center gap-3">
          {isLive && (
            <div className="flex items-center gap-1.5 text-tiny-semibold text-neutral-n500 dark:text-neutral-n300 bg-success-10 dark:bg-success-950/40 px-2 py-0.5 rounded-full border border-success-20 dark:border-success-800">
              <span className="w-2 h-2 rounded-full bg-success-50 animate-pulse" />
              <span>Live</span>
            </div>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel metrik"
              className="p-1 rounded-lg text-neutral-n400 hover:text-neutral-n700 hover:bg-neutral-n20 dark:hover:bg-neutral-n700 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Binary Prediction & Confidence Summary Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-tiny-medium text-neutral-n600 dark:text-neutral-n300 bg-neutral-n20 dark:bg-neutral-n700/60 px-3 py-2 rounded-lg border border-neutral-n30 dark:border-neutral-n600">
        <span>
          Status Okupansi:{' '}
          <strong className="text-neutral-n900 dark:text-neutral-n10">
            {statusLevel === 'occupied' ? 'Ada Orang' : 'Tidak Ada Orang'}
          </strong>
        </span>
        {confidence && (
          <span>
            Confidence ML:{' '}
            <strong className="text-primary-700 dark:text-primary-300">
              {confidence}
            </strong>
          </span>
        )}
      </div>

      {/* Grid of 5 ML Feature Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {metrics.map((m, idx) => (
          <MetricCard
            key={idx}
            label={m.label}
            value={m.value}
            unit={m.unit}
            color={m.color}
            trend={m.trend}
            chartHeight="h-16"
          />
        ))}
      </div>

      {/* Footer Updated At */}
      <div className="text-tiny-normal text-neutral-n400 dark:text-neutral-n400 text-right pt-0.5">
        {updatedAt}
      </div>
    </div>
  )
}
