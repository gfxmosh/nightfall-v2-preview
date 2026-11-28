import { useEffect, useRef } from "react"
import type { Map as MapLibreMap, MapMouseEvent } from "maplibre-gl"
import type { Observation } from "@/lib/dashboard"
import { areaFeatures } from "@/lib/spatial"

const sourceId = "research-observation-areas"
const fillId = "research-observation-area-fill"
const outlineId = "research-observation-area-outline"
const selectedId = "research-observation-area-selected"
const casingId = "research-observation-area-casing"
const color = ["get", "color"] as const

export function useObservationAreas(
  map: MapLibreMap | undefined, records: Observation[], activeId: string | null,
  drawing: boolean, editingId: string | undefined, onSelect: (id: string) => void,
) {
  const latest = useRef({ activeId, drawing, onSelect })
  latest.current = { activeId, drawing, onSelect }

  useEffect(() => {
    if (!map) return
    map.addSource(sourceId, { type: "geojson", data: areaFeatures([]) })
    map.addLayer({ id: fillId, source: sourceId, type: "fill", paint: { "fill-color": [...color], "fill-opacity": 0.25 } })
    map.addLayer({ id: casingId, source: sourceId, type: "line", paint: { "line-color": "#ffffff", "line-width": 2.75, "line-opacity": 0.8 } })
    map.addLayer({ id: outlineId, source: sourceId, type: "line", paint: { "line-color": [...color], "line-width": 1.35 } })
    map.addLayer({ id: selectedId, source: sourceId, type: "line", filter: ["==", ["get", "observationId"], ""],
      paint: { "line-color": [...color], "line-width": 2.7 } })

    const select = (event: MapMouseEvent) => {
      if (latest.current.drawing) return
      const ids = [...new Set(map.queryRenderedFeatures(event.point, { layers: [fillId] })
        .map(feature => String(feature.properties.observationId)))].sort()
      if (ids.length) latest.current.onSelect(ids[(ids.indexOf(latest.current.activeId ?? "") + 1) % ids.length])
    }
    const enter = () => { if (!latest.current.drawing) map.getCanvas().style.cursor = "pointer" }
    const leave = () => { if (!latest.current.drawing) map.getCanvas().style.cursor = "" }
    map.on("click", select)
    map.on("mouseenter", fillId, enter)
    map.on("mouseleave", fillId, leave)
    return () => {
      map.off("click", select)
      map.off("mouseenter", fillId, enter)
      map.off("mouseleave", fillId, leave)
      for (const id of [selectedId, outlineId, casingId, fillId]) map.removeLayer(id)
      map.removeSource(sourceId)
    }
  }, [map])

  useEffect(() => {
    if (map) map.getSource<import("maplibre-gl").GeoJSONSource>(sourceId)?.setData(areaFeatures(records, editingId))
  }, [map, records, editingId])

  useEffect(() => {
    map?.setFilter(selectedId, ["==", ["get", "observationId"], activeId ?? ""])
  }, [map, activeId])
}
