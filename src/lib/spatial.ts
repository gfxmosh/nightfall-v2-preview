import area from "@turf/area"
import type { FeatureCollection, Polygon } from "geojson"
import type { Map as MapLibreMap } from "maplibre-gl"
import type { Observation } from "@/lib/dashboard"

export function researcherIdentity(record: Observation) {
  const hash = [...record.researcherId].reduce((value, char) => Math.imul(value ^ char.charCodeAt(0), 16777619), 2166136261) >>> 0
  const code = hash.toString(36).slice(-5).toUpperCase()
  const color = record.assignedColor && /^#[0-9a-f]{6}$/i.test(record.assignedColor)
    ? record.assignedColor
    : `hsl(${hash % 360}, 72%, 43%)`
  return { id: record.researcherId, name: record.author || `Researcher ${code}`, color, code }
}

export function areaLabel(geometry: Polygon) {
  const measured = area(geometry)
  const formatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: measured >= 1_000_000 ? 2 : 0 })
  return measured >= 1_000_000 ? `${formatter.format(measured / 1_000_000)} km²` : `${formatter.format(measured)} m²`
}

export function areaFeatures(records: Observation[], hiddenId?: string): FeatureCollection<Polygon> {
  return {
    type: "FeatureCollection",
    features: records.flatMap(record => record.geometry?.type === "Polygon" && record.id !== hiddenId ? [{
      type: "Feature", id: record.id, geometry: record.geometry,
      properties: { observationId: record.id, color: researcherIdentity(record).color },
    }] : []),
  }
}

export function focusObservation(map: MapLibreMap, record: Observation, overlayHeight: number) {
  const height = map.getContainer().clientHeight
  const width = map.getContainer().clientWidth
  const top = Math.min(108, height / 4)
  const bottom = Math.min(overlayHeight + 62, height - top - 50)
  const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 550
  if (!record.geometry) {
    if (record.coordinates.every(Number.isFinite)) map.easeTo({
      center: record.coordinates, zoom: Math.max(15, Math.min(17, map.getZoom())),
      offset: [0, (top - bottom) / 2], duration,
    })
    return
  }
  const bounds = record.geometry.coordinates.flat().reduce<[number, number, number, number]>((box, [lng, lat]) => [
    Math.min(box[0], lng), Math.min(box[1], lat), Math.max(box[2], lng), Math.max(box[3], lat),
  ], [Infinity, Infinity, -Infinity, -Infinity])
  if (bounds.every(Number.isFinite)) map.fitBounds(bounds, {
    padding: { top, bottom, left: Math.min(52, width / 8), right: Math.min(68, width / 8) },
    maxZoom: 18, duration,
  })
}
