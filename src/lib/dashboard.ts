import type { Polygon } from "geojson"
import type { Map as MapLibreMap } from "maplibre-gl"

export type ShapeKind = "freehand" | "polygon" | "rectangle" | "circle"
export type DraftArea = { kind: ShapeKind; geometry: Polygon }

export type Observation = {
  id: string
  site: string
  date: string
  time: string
  author: string | null
  authorAvatar?: string
  researcherId: string
  assignedColor?: string
  moving: number
  stationary: number
  lux: number | null
  weather: string
  notes: string
  photos: string[]
  coordinates: [number, number]
  geometry: Polygon | null
  geometryType: ShapeKind | null
  owned: boolean
}

export type DashboardState = {
  ready: boolean
  layers: { id: string; name: string; color: string; count: string; visible: boolean }[]
  radius: string
  mapStatus: string
  view: string
  account: { name: string; email: string; role: string; avatar?: string } | null
  canResearch: boolean
  publicStatus: string
  spatialAvailable: boolean
  records: Observation[]
}

export type DashboardBridge = {
  read: () => DashboardState
  map: () => MapLibreMap | undefined
  subscribe: (update: () => void) => () => void
  resize: () => void
  toggleLayer: (index: number, visible: boolean) => void
  select: (id: "radius", value: string) => void
  click: (id: "pick" | "view" | "fit" | "refreshobs" | "exportobs") => void
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  editorBusy: () => boolean
  startObservation: () => void
  editObservation: (id: string) => void
  stageArea: (draft: DraftArea, coordinate: number[]) => void
  showPhotos: (id: string) => void
  deleteObservation: (id: string) => Promise<string | undefined>
  attachEditorEvents: (handlers: { onSaved: () => void; onCancel: () => void }) => () => void
  cancelLocation: () => void
  selectMapCenter: () => void
  setDrawing: (drawing: boolean) => void
}

declare global {
  interface Window {
    nightlifeDashboard: DashboardBridge
  }
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}
