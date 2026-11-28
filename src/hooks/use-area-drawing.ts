import { useEffect, useRef, useState } from "react"
import simplify from "@turf/simplify"
import type { Polygon } from "geojson"
import {
  TerraDraw, TerraDrawCircleMode, TerraDrawFreehandMode, TerraDrawModeUndoRedo,
  TerraDrawPolygonMode, TerraDrawRectangleMode, TerraDrawSelectMode,
  type GeoJSONStoreFeatures, ValidateMinAreaSquareMeters, ValidateNotSelfIntersecting,
} from "terra-draw"
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter"
import type { Map as MapLibreMap } from "maplibre-gl"
import type { DraftArea, ShapeKind } from "@/lib/dashboard"

// Simplify in screen space so the maximum deviation stays below one pixel
// at the drawing zoom. Keep the original geographic vertices verbatim.
function simplifyTrace(geometry: Polygon, map: MapLibreMap): Polygon {
  const originals = new Map<string, number[]>()
  const projected = geometry.coordinates[0].map(coordinate => {
    const { x, y } = map.project([coordinate[0], coordinate[1]])
    const point = [x, y]
    originals.set(point.join(","), coordinate)
    return point
  })
  const ring = simplify<Polygon>({ type: "Polygon", coordinates: [projected] },
    { tolerance: 0.75, highQuality: true }).coordinates[0]
  return { type: "Polygon", coordinates: [ring.map(point => originals.get(point.join(","))!)] }
}
const shapes: ShapeKind[] = ["freehand", "polygon", "rectangle", "circle"]

export function useAreaDrawing(map: MapLibreMap | undefined, active: boolean, original?: DraftArea) {
  const control = useRef<TerraDraw | null>(null)
  const history = useRef<DraftArea[]>([])
  const hasSavedBaseline = useRef(false)
  const restore = useRef<((draft: DraftArea) => boolean) | null>(null)
  const [draft, setDraft] = useState<DraftArea | null>(null)
  const [canUndo, setCanUndo] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!map || !active) return
    history.current = []
    hasSavedBaseline.current = false
    const validate = (feature: GeoJSONStoreFeatures) => {
      const intersection = ValidateNotSelfIntersecting(feature)
      return intersection.valid ? ValidateMinAreaSquareMeters(feature, 1) : intersection
    }
    const ink = getComputedStyle(document.documentElement).getPropertyValue("--drawing-ink").trim() as `#${string}`
    const styles = { fillColor: ink, fillOpacity: 0.25, outlineColor: ink, outlineWidth: 2 }
    const common = {
      styles,
      validation: (feature: GeoJSONStoreFeatures, context: { updateType: string }) => {
        if (context.updateType !== "finish") return { valid: true }
        const result = validate(feature)
        setError(result.valid ? "" : "The boundary must enclose an area and cannot cross itself.")
        return result
      },
    }
    const adapter = new TerraDrawMapLibreGLAdapter({ map, coordinatePrecision: 7 })
    // Terra Draw normally re-enables drag pan after every pointer release.
    adapter.setDraggability = () => map.dragPan.disable()
    const draw = new TerraDraw({
      adapter,
      modes: [
        new TerraDrawFreehandMode({ ...common, drawInteraction: "click-drag", minDistance: 2 }),
        new TerraDrawPolygonMode(common),
        new TerraDrawRectangleMode({ ...common, drawInteraction: "click-move-or-drag" }),
        new TerraDrawCircleMode({ ...common, drawInteraction: "click-move-or-drag", segments: 64 }),
        new TerraDrawSelectMode({
          keyEvents: { deselect: null, delete: null, rotate: null, scale: null },
          styles: { selectedPolygonColor: ink, selectedPolygonFillOpacity: 0.25, selectedPolygonOutlineColor: ink, selectedPolygonOutlineWidth: 2 },
          flags: {
            freehand: { feature: { validation: validate, draggable: true, coordinates: { draggable: true } } },
            polygon: { feature: { validation: validate, draggable: true, coordinates: { draggable: true, midpoints: { draggable: true } } } },
            rectangle: { feature: { validation: validate, draggable: true, coordinates: { resizable: "opposite" } } },
            circle: { feature: { validation: validate, draggable: true, coordinates: { resizable: "center-fixed" } } },
          },
        }),
      ],
      undoRedo: { modeLevel: new TerraDrawModeUndoRedo() },
    })
    let frame = 0
    const sync = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!draw.enabled) return
        const feature = draw.getSnapshot().find(item => item.geometry.type === "Polygon" && !item.properties.currentlyDrawing)
        const shape = feature?.properties.mode as ShapeKind
        setDraft(feature?.geometry.type === "Polygon" && shapes.includes(shape) ? { kind: shape, geometry: feature.geometry } : null)
        setCanUndo(feature
          ? history.current.length > (hasSavedBaseline.current ? 1 : 0)
          : history.current.length > 0)
      })
    }
    const capture = () => {
      if (!draw.enabled) return
      const feature = draw.getSnapshot().find(item => item.geometry.type === "Polygon" && !item.properties.currentlyDrawing)
      const shape = feature?.properties.mode as ShapeKind
      if (feature?.geometry.type === "Polygon" && shapes.includes(shape) &&
          JSON.stringify(history.current.at(-1)?.geometry) !== JSON.stringify(feature.geometry)) {
        history.current.push({ kind: shape, geometry: feature.geometry })
      }
    }
    const finishPointer = () => queueMicrotask(() => { capture(); sync() })
    draw.on("finish", (id, context) => {
      if (context.action !== "draw") {
        capture()
        sync()
        return
      }
      queueMicrotask(() => {
        if (!draw.enabled) return
        const feature = draw.getSnapshotFeature(id)
        if (feature?.geometry.type !== "Polygon") return
        const geometry = simplifyTrace(feature.geometry, map)
        if (geometry.coordinates[0].length < feature.geometry.coordinates[0].length &&
            validate({ ...feature, geometry }).valid) {
          draw.updateFeatureGeometry(id, geometry)
        }
        draw.setMode("select")
        draw.selectFeature(id)
        capture()
        sync()
      })
    })
    draw.on("change", sync)
    draw.on("history", sync)
    const handlers = [map.dragPan, map.dragRotate, map.doubleClickZoom, map.touchZoomRotate, map.keyboard, map.scrollZoom, map.boxZoom]
    const enabled = handlers.filter(handler => handler.isEnabled())
    draw.start()
    enabled.forEach(handler => handler.disable())
    const canvas = map.getCanvas()
    const stopCamera = () => { map.stop() }
    canvas.addEventListener("pointerdown", stopCamera, true)
    canvas.addEventListener("pointerup", finishPointer)
    control.current = draw
    setDraft(null)
    setError("")
    draw.setMode("freehand")
    restore.current = saved => {
      const id = crypto.randomUUID()
      const [result] = draw.addFeatures([{ type: "Feature", id, geometry: saved.geometry, properties: { mode: saved.kind } }])
      if (!result.valid) return false
      draw.setMode("select")
      draw.selectFeature(id)
      return true
    }
    if (original) {
      if (restore.current(original)) {
        history.current = [original]
        hasSavedBaseline.current = true
      } else setError("This saved boundary could not be loaded. You can trace a replacement.")
    }
    sync()
    return () => {
      cancelAnimationFrame(frame)
      canvas.removeEventListener("pointerdown", stopCamera, true)
      canvas.removeEventListener("pointerup", finishPointer)
      draw.stop()
      enabled.forEach(handler => handler.enable())
      restore.current = null
      control.current = null
    }
  }, [map, active, original])

  function redraw() {
    const draw = control.current
    if (!draw) return
    draw.setMode("freehand")
    draw.clear()
    setDraft(null)
    setError("")
  }

  function undo() {
    const draw = control.current
    if (!draw) return
    const feature = draw.getSnapshot().find(item => item.geometry.type === "Polygon" && !item.properties.currentlyDrawing)
    if (feature?.id == null) {
      redraw()
      const previous = history.current.at(-1)
      if (previous) restore.current?.(previous)
      return
    }
    const last = history.current.at(-1)
    if (last && JSON.stringify(last.geometry) !== JSON.stringify(feature.geometry)) {
      history.current.push({ kind: last.kind, geometry: feature.geometry as DraftArea["geometry"] })
    }
    if (history.current.length <= (hasSavedBaseline.current ? 1 : 0)) return
    history.current.pop()
    const previous = history.current.at(-1)
    redraw()
    if (previous) restore.current?.(previous)
  }

  return { draft, canUndo, error, redraw, undo }
}
