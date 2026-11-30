import { createServerFn } from '@tanstack/react-start'
import { api } from './api'
import { handleApiError } from './errorService'

export interface ModelComparisonItem {
  name: string
  accuracy: number
  precision_macro: number
  recall_macro: number
  f1_macro: number
  specificity: number
  mae: number
  rmse: number
  error_rate: number
  confusion_matrix: [[number, number], [number, number]]
}

export interface FeatureStatSummary {
  min: number
  q25?: number
  median?: number
  mean: number
  q75?: number
  max: number
  std?: number
}

export interface ModelInfoData {
  model_name: string
  version: string
  deployed_at: string
  accuracy: number
  precision_macro: number
  recall_macro: number
  f1_macro: number
  specificity: number
  mae: number
  rmse: number
  error_rate: number
  confusion_matrix: [[number, number], [number, number]]
  pipeline_steps: string[]
  target_classes: Record<string, string>
  dataset: {
    total_rows: number
    train_rows: number
    test_rows: number
    missing_values: number
    class_counts: Record<string, number>
    features: string[]
    feature_stats: Record<string, FeatureStatSummary>
    feature_ranges: Record<string, { min: number; max: number }>
    feature_correlations: Record<string, number>
  }
  models_comparison: ModelComparisonItem[]
}

export interface ModelInfoResponse {
  success: boolean
  message: string
  data: ModelInfoData
}

export const getModelInfo = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ModelInfoResponse> => {
    try {
      const response = await api.get<ModelInfoResponse>('/v1/model/info')
      return response.data
    } catch (error) {
      return handleApiError(error)
    }
  },
)
