import {
  Activity,
  Award,
  CheckCircle2,
  Crosshair,
  Gauge,
  ShieldCheck,
  Target,
} from 'lucide-react'
import type { ModelInfoData } from '#/services/modelService'
import { cn } from '#/lib/utils'

export interface ModelOverviewCardProps {
  data: ModelInfoData
  className?: string
}

interface IndicatorCardItem {
  label: string
  value: string
  sublabel: string
  icon: typeof Award
  accentClass: string
}

export function ModelOverviewCard({ data, className }: ModelOverviewCardProps) {
  const cm = data.confusion_matrix
  const totalTest = cm[0][0] + cm[0][1] + cm[1][0] + cm[1][1]
  const correctCount = cm[0][0] + cm[1][1]

  const indicators: IndicatorCardItem[] = [
    {
      label: 'Accuracy:',
      value: `${(data.accuracy * 100).toFixed(2)}%`,
      sublabel: `${correctCount.toLocaleString('id-ID')} / ${totalTest.toLocaleString('id-ID')} prediksi tepat`,
      icon: Award,
      accentClass:
        'text-primary-600 bg-primary-50 border-primary-200 dark:bg-primary-950/60 dark:border-primary-800 dark:text-primary-300',
    },
    {
      label: 'F1-Score:',
      value: data.f1_macro.toFixed(4),
      sublabel: `Macro Average (${(data.f1_macro * 100).toFixed(2)}%)`,
      icon: Gauge,
      accentClass:
        'text-teal-600 bg-teal-50 border-teal-200 dark:bg-teal-950/60 dark:border-teal-800 dark:text-teal-300',
    },
    {
      label: 'Precision:',
      value: data.precision_macro.toFixed(4),
      sublabel: `Macro Average (${(data.precision_macro * 100).toFixed(2)}%)`,
      icon: Crosshair,
      accentClass:
        'text-indigo-600 bg-indigo-50 border-indigo-200 dark:bg-indigo-950/60 dark:border-indigo-800 dark:text-indigo-300',
    },
    {
      label: 'Recall:',
      value: data.recall_macro.toFixed(4),
      sublabel: `Sensitivity Macro (${(data.recall_macro * 100).toFixed(2)}%)`,
      icon: Target,
      accentClass:
        'text-orange-600 bg-orange-50 border-orange-200 dark:bg-orange-950/60 dark:border-orange-800 dark:text-orange-300',
    },
    {
      label: 'Specificity (TNR):',
      value: `${(data.specificity * 100).toFixed(2)}%`,
      sublabel: `MAE Klasifikasi: ${data.mae.toFixed(4)}`,
      icon: ShieldCheck,
      accentClass:
        'text-success-60 bg-success-5 border-success-20 dark:bg-success-950/50 dark:border-success-80 dark:text-success-30',
    },
    {
      label: 'Error Rate / RMSE:',
      value: `${(data.error_rate * 100).toFixed(2)}%`,
      sublabel: `RMSE Klasifikasi: ${data.rmse.toFixed(4)}`,
      icon: Activity,
      accentClass:
        'text-rose-600 bg-rose-50 border-rose-200 dark:bg-rose-950/50 dark:border-rose-800 dark:text-rose-300',
    },
  ]

  return (
    <div
      className={cn(
        'bg-white dark:bg-neutral-n800 border border-neutral-n40 dark:border-neutral-n700 rounded-2xl p-5 sm:p-6 shadow-xs space-y-6',
        className,
      )}
    >
      {/* Header Metadata (Selaras Figma 13:72) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-n30 dark:border-neutral-n700">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl sm:text-[22px] font-bold text-neutral-n900 dark:text-neutral-n10 tracking-tight">
              Model: {data.model_name} (V{data.version})
            </h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-success-5 text-success-70 border border-success-20 dark:bg-success-950/50 dark:text-success-30 dark:border-success-80">
              <CheckCircle2 className="size-3.5" />
              <span>Aktif di Produksi</span>
            </span>
          </div>
          <p className="text-sm sm:text-base font-medium text-neutral-n600 dark:text-neutral-n300">
            Deployed: {data.deployed_at}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="px-3 py-1.5 rounded-lg bg-primary-50 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300 border border-primary-200 dark:border-primary-800">
            Pipeline: {data.pipeline_steps.join(' → ')}
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-neutral-n20 dark:bg-neutral-n700 text-neutral-n700 dark:text-neutral-n200 border border-neutral-n30 dark:border-neutral-n600">
            Dataset: {data.dataset.total_rows.toLocaleString('id-ID')} baris
            (Split 70/30)
          </span>
        </div>
      </div>

      {/* 6 Main Metric Cards (3x2 Grid mengacu pada Figma Node 13:72) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {indicators.map((item) => {
          const Icon = item.icon
          return (
            <div
              key={item.label}
              className="group relative bg-neutral-n10 dark:bg-neutral-n700/60 border border-neutral-n40 dark:border-neutral-n600 rounded-2xl p-6 flex flex-col items-center justify-center text-center shadow-sm hover:shadow-md hover:border-primary-300 dark:hover:border-primary-600 transition-all min-h-[185px]"
            >
              <div
                className={cn(
                  'absolute top-4 right-4 size-8 rounded-lg border flex items-center justify-center',
                  item.accentClass,
                )}
              >
                <Icon className="size-4" />
              </div>

              <p className="text-xl sm:text-2xl font-bold text-neutral-n100 dark:text-neutral-n200 tracking-tight">
                {item.label}
              </p>

              <p className="mt-2 text-4xl sm:text-5xl font-extrabold text-primary-950 dark:text-neutral-n10 tracking-tight tabular-nums">
                {item.value}
              </p>

              <p className="mt-2 text-xs font-medium text-neutral-n200 dark:text-neutral-n300">
                {item.sublabel}
              </p>
            </div>
          )
        })}
      </div>
    </div>
  )
}
