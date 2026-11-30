import * as React from 'react'
import { cn } from '#/lib/utils'

export type StatusLevelType = 'occupied' | 'empty'

export interface StatusLevelProps extends React.HTMLAttributes<HTMLSpanElement> {
  status: StatusLevelType
  size?: 'sm' | 'md' | 'lg'
  showDot?: boolean
}

const statusLevelVariants: Record<
  StatusLevelType,
  { bg: string; dot: string; label: string }
> = {
  occupied: {
    bg: 'bg-primary-50 text-primary-800 border border-primary-200 dark:bg-primary-950/60 dark:text-primary-200 dark:border-primary-800',
    dot: 'bg-primary-600',
    label: 'Ada Orang',
  },
  empty: {
    bg: 'bg-success-5 text-success-80 border border-success-20 dark:bg-success-950/50 dark:text-success-30 dark:border-success-80',
    dot: 'bg-success-60',
    label: 'Tidak Ada Orang',
  },
}

const sizeClasses = {
  sm: 'px-2 py-0.5 text-[10px] leading-[14px] tracking-tight font-semibold gap-1',
  md: 'px-2.5 py-0.5 text-[11px] leading-[15px] tracking-tight font-semibold gap-1.5',
  lg: 'px-3 py-1 text-tiny-semibold gap-1.5',
}

export function StatusLevel({
  status,
  size = 'md',
  showDot = false,
  className,
  children,
  ...props
}: StatusLevelProps) {
  const variant = statusLevelVariants[status]

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-full font-sans transition-colors select-none',
        variant.bg,
        sizeClasses[size],
        className,
      )}
      {...props}
    >
      {showDot && (
        <span
          className={cn(
            'rounded-full shrink-0',
            variant.dot,
            size === 'sm' ? 'w-1.5 h-1.5' : 'w-2 h-2',
          )}
        />
      )}
      {children ?? variant.label}
    </span>
  )
}
