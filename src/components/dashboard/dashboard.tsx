import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Crosshair, MapPin } from "lucide-react"
import pointOnFeature from "@turf/point-on-feature"
import { toast } from "sonner"
import { DashboardHeader } from "@/components/dashboard/header"
import { ExplorerSidebar, type ResearchFilters } from "@/components/dashboard/explorer-sidebar"
import { ObservationCarousel } from "@/components/dashboard/observation-carousel"
import { Button } from "@/components/ui/button"
import { MapToolbar } from "@/components/dashboard/map-toolbar"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { SidebarProvider } from "@/components/ui/sidebar"
import { useObservationAreas } from "@/hooks/use-observation-areas"
import type { DashboardBridge, DraftArea, Observation } from "@/lib/dashboard"
import { areaLabel, focusObservation, researcherIdentity } from "@/lib/spatial"

const DrawingTools = lazy(() => import("@/components/dashboard/drawing-tools").then(module => ({ default: module.DrawingTools })))

const ObservationDetails = lazy(() => import("@/components/dashboard/observation-details").then(module => ({ default: module.ObservationDetails })))

// Moving the original elements preserves MapLibre state, form handlers and photo files.
function ExplorerMount({ id }: { id: "mapwrap" | "field" }) {
  const host = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = document.getElementById(id)
    if (!element || !host.current) return
    const parent = element.parentNode
    const next = element.nextSibling
    host.current.append(element)
    return () => { parent?.insertBefore(element, next) }
  }, [id])
  return <div ref={host} className={id === "mapwrap" ? "map-host" : "field-host"} />
}

export function Dashboard({ bridge }: { bridge: DashboardBridge }) {
  const [state, setState] = useState(() => bridge.read())
  const [filters, setFilters] = useState<ResearchFilters>({ researcher: "all", date: "", time: "" })
  const [activeId, setActiveId] = useState<string | null>(null)
  const [detailsId, setDetailsId] = useState<string | null>(null)
  const [drawing, setDrawing] = useState<{ record?: Observation; original?: DraftArea } | null>(null)
  const [editor, setEditor] = useState<{ record?: Observation; draft?: DraftArea } | null>(null)
  const workspace = useRef<HTMLElement>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const sync = useCallback(() => setState(bridge.read()), [bridge])
  const map = state.ready ? bridge.map() : undefined
  const pickCampus = state.mapStatus.startsWith("Click the verified campus")
  const records = useMemo(() => state.records.filter(record =>
    (filters.researcher === "all" || record.researcherId === filters.researcher) &&
    (!filters.date || record.date === filters.date) && (!filters.time || record.time === filters.time)
  ), [state.records, filters])
  const researchers = useMemo(() => [...new Map(state.records.map(record => {
    const identity = researcherIdentity(record)
    return [identity.id, identity]
  })).values()].sort((a, b) => a.name.localeCompare(b.name)), [state.records])
  const record = state.records.find(record => record.id === detailsId)
  const selected = records.some(record => record.id === activeId) ? activeId : null

  useObservationAreas(map, records, selected, Boolean(drawing) || pickCampus, drawing?.record?.id, setActiveId)

  useEffect(() => {
    const unsubscribe = bridge.subscribe(sync)
    sync()
    return unsubscribe
  }, [bridge, sync])

  useEffect(() => {
    const element = workspace.current
    if (!element) return
    const observer = new ResizeObserver(() => bridge.resize())
    observer.observe(element)
    bridge.resize()
    return () => observer.disconnect()
  }, [bridge])

  useEffect(() => bridge.attachEditorEvents({
    onSaved: () => { setEditor(null); toast.success("Observation saved"); sync() },
    onCancel: () => { bridge.startObservation(); setEditor(null) },
  }), [bridge, sync])

  useEffect(() => {
    if (!state.canResearch) {
      setDrawing(null)
      setEditor(null)
    }
  }, [state.canResearch])

  useEffect(() => {
    bridge.setDrawing(Boolean(drawing))
    return () => { bridge.setDrawing(false) }
  }, [bridge, drawing])

  useEffect(() => {
    if (!drawing && !pickCampus) return
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      if (drawing) setDrawing(null)
      else bridge.cancelLocation()
    }
    window.addEventListener("keydown", onEscape)
    return () => window.removeEventListener("keydown", onEscape)
  }, [bridge, drawing, pickCampus])

  function selectAndFocus(record: Observation) {
    setActiveId(record.id)
    if (!map || drawing || pickCampus) return
    const overlay = workspace.current?.querySelector(".observation-dock")
    focusObservation(map, record, overlay?.getBoundingClientRect().height ?? 0)
  }

  function startDrawing(record?: Observation) {
    if (!map || !state.canResearch || (record && !record.owned)) return
    setDetailsId(null)
    if (record) selectAndFocus(record)
    else map.stop()
    setDrawing({ record, original: record?.geometry ? { geometry: record.geometry, kind: record.geometryType ?? "polygon" } : undefined })
  }

  function openEditor(record?: Observation, draft?: DraftArea) {
    if (!state.canResearch || (record && !record.owned)) return
    if (record) bridge.editObservation(record.id)
    else bridge.startObservation()
    if (draft) bridge.stageArea(draft, pointOnFeature(draft.geometry).geometry.coordinates)
    setDrawing(null)
    setDetailsId(null)
    setEditor({ record, draft })
  }

  return (
    <SidebarProvider className="dashboard-shell" style={{ "--sidebar-width": "17.5rem" } as React.CSSProperties}>
      <DashboardHeader account={state.account} bridge={bridge} addButton={addButton}
        onCreate={state.canResearch ? () => startDrawing() : undefined} createDisabled={!map || Boolean(drawing) || pickCampus} />
      <div className="dashboard-body">
        <ExplorerSidebar state={state} bridge={bridge} sync={sync} filters={filters} researchers={researchers}
          onFilters={value => { setActiveId(null); setFilters(value) }}
          onPickCampus={() => { setDrawing(null); bridge.click("pick") }} />
        <section ref={workspace} role="main" aria-label="Berlin research map" className="map-workspace" data-drawing={Boolean(drawing)}>
          <ExplorerMount id="mapwrap" />
          <div className="map-heading">
            <span className="map-heading-icon"><MapPin aria-hidden="true" className="size-4" /></span>
            <div className="min-w-0">
              <h2 className="m-0 text-sm font-semibold tracking-tight">Berlin, Germany</h2>
              <p className="m-0 text-xs text-muted-foreground">{Number(state.radius) / 1000} km study radius</p>
            </div>
          </div>
          <MapToolbar map={map} view={state.view} toggleView={() => bridge.click("view")} researchers={researchers}
            locked={Boolean(drawing) || pickCampus} onDraw={state.canResearch ? () => startDrawing() : undefined} />

          {drawing && map && <Suspense fallback={<p className="drawing-panel m-0 text-sm" role="status">Loading drawing tools…</p>}><DrawingTools map={map} original={drawing.original}
            cancel={() => { setDrawing(null); requestAnimationFrame(() => addButton.current?.focus()) }}
            accept={draft => openEditor(drawing.record, draft)} /></Suspense>}

          {pickCampus && <div className="map-message flex flex-wrap items-center justify-between gap-2">
            <p role="status" className="m-0 flex items-center gap-2 text-sm"><Crosshair className="size-4" />{state.mapStatus}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => bridge.selectMapCenter()}>Use map centre</Button>
              <Button size="sm" variant="ghost" onClick={() => bridge.cancelLocation()}>Cancel</Button>
            </div>
          </div>}
          {!drawing && !pickCampus && state.mapStatus && !/mapped features/.test(state.mapStatus) &&
            <p role="status" className="map-message spatial-map-status m-0 text-xs">{state.mapStatus}</p>}
          <ObservationCarousel records={records} activeId={selected} onSelect={selectAndFocus}
            onDetails={record => { selectAndFocus(record); setDetailsId(record.id) }} />
        </section>
      </div>

      {record && <Suspense fallback={null}><ObservationDetails record={record} bridge={bridge} close={() => setDetailsId(null)}
        onEdit={() => openEditor(record)} onDraw={() => startDrawing(record)} /></Suspense>}

      <Sheet open={Boolean(editor) && state.canResearch} onOpenChange={open => {
        if (!open && !bridge.editorBusy()) {
          bridge.startObservation()
          setEditor(null)
        }
      }}>
        <SheetContent className="observation-sheet overflow-y-auto" onCloseAutoFocus={event => {
          event.preventDefault()
          addButton.current?.focus()
        }}>
          <SheetHeader>
            <SheetTitle>{editor?.record ? "Edit observation" : "New observation"}</SheetTitle>
            <SheetDescription>
              {editor?.draft ? `Selected area: ${areaLabel(editor.draft.geometry)}. ` : ""}
              Record field evidence and attach photographs. Times use Berlin local time.
            </SheetDescription>
            {editor?.draft && !state.spatialAvailable && <p className="m-0 text-xs text-destructive" role="status">Spatial saving requires the database migration.</p>}
          </SheetHeader>
          <ExplorerMount id="field" />
        </SheetContent>
      </Sheet>
    </SidebarProvider>
  )
}
