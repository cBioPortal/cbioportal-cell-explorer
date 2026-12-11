/// <reference types="vite/client" />

declare module '*?worker' {
  const WorkerConstructor: new () => Worker
  export default WorkerConstructor
}

declare module '@cbioportal-cell-explorer/profiler' {
  import type { FC, ReactElement, ReactNode } from 'react'

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export const ProfileBar: FC<{
    profiler?: any
    onSave?: (entries: unknown[]) => void
    renderLink?: (children: ReactNode) => ReactElement
    onHide?: () => void
  }>
  export const ProfilePage: FC
  export const PROFILE_BAR_HEIGHT: number

  // Used by the admin Performance tab.
  export interface ProfileEntry {
    id: number
    method: string
    key: string
    label?: string
    cacheHit: boolean
    aborted?: boolean
    startTime: number
    duration: number
    chunks?: { arrayShape: number[]; chunkShape: number[]; dtype: string; sharded: boolean }
    fetches?: { requests: number; bytes: number }
  }
  export interface ProfileSession {
    url: string
    timestamp: number
    nObs: number
    nVar: number
    entries: ProfileEntry[]
  }
  export function getProfileHistory(): ProfileSession[]
  export function removeProfileSession(index: number): void
  export function importProfileHistory(file: File): Promise<{ success: boolean; count?: number; error?: string }>
  type SessionCharts = FC<{ sessions: { label: string; entries: ProfileEntry[] }[]; width?: number; height?: number }>
  type EntryChart = FC<{ entries: ProfileEntry[]; width?: number; height?: number }>
  export const MethodBreakdownChart: SessionCharts
  export const CacheEfficiencyChart: SessionCharts
  export const BytesByMethodChart: EntryChart
  export const RequestsByMethodChart: EntryChart
  export const BytesVsDurationChart: EntryChart
  export const SessionWaterfallChart: EntryChart
  export function saveProfileSession(
    datasetUrl: string | null,
    nObs: number,
    nVar: number,
    entries: unknown[],
  ): void
}

declare const __APP_VERSION__: string
declare const __COMMIT_HASH__: string
