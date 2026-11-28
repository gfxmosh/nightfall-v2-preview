import { Compass, Layers3, Minus, PencilRuler, Plus } from "lucide-react"
import type { Map as MapLibreMap } from "maplibre-gl"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { ResearcherOption } from "./explorer-sidebar"

export function MapToolbar({ map, view, toggleView, researchers, onDraw, locked }: {
  map?: MapLibreMap
  view: string
  toggleView: () => void
  researchers: ResearcherOption[]
  onDraw?: () => void
  locked: boolean
}) {
  const is3D = view === "Return to 2D"
  const unavailable = !map || locked
  const cameraOptions = () => ({ duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 300 })

  return (
    <div className="map-toolbar" role="group" aria-label="Map tools">
      <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Zoom in" disabled={unavailable}
        onClick={() => map?.zoomIn(cameraOptions())}><Plus /></Button></TooltipTrigger><TooltipContent side="bottom">Zoom in</TooltipContent></Tooltip>
      <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Zoom out" disabled={unavailable}
        onClick={() => map?.zoomOut(cameraOptions())}><Minus /></Button></TooltipTrigger><TooltipContent side="bottom">Zoom out</TooltipContent></Tooltip>
      <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Reset bearing to north" disabled={unavailable}
        onClick={() => map?.resetNorth(cameraOptions())}><Compass /></Button></TooltipTrigger><TooltipContent side="bottom">Reset north</TooltipContent></Tooltip>
      <span className="map-toolbar-separator" />
      <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon-sm" aria-label={is3D ? "Switch to 2D map" : "Switch to 3D map"}
        aria-pressed={is3D} disabled={unavailable} onClick={toggleView}><span className="text-xs font-semibold">{is3D ? "2D" : "3D"}</span></Button></TooltipTrigger>
        <TooltipContent side="bottom">{is3D ? "Switch to 2D" : "Switch to 3D"}</TooltipContent></Tooltip>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Map legend"><Layers3 /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-h-64 min-w-44 overflow-y-auto">
          <DropdownMenuLabel>Map legend</DropdownMenuLabel>
          {researchers.length > 0 && <p className="m-0 px-2 pb-2 text-xs text-muted-foreground">Select overlapping areas again to cycle through them.</p>}
          {researchers.map(researcher => <div key={researcher.id} className="flex items-center gap-2 px-2 py-1 text-xs">
            <span className="researcher-swatch" style={{ background: researcher.color }} />{researcher.name}
          </div>)}
          <DropdownMenuSeparator />
          <div className="flex items-center gap-2 px-2 py-1 text-xs"><span className="boundary-key" />Study boundary</div>
        </DropdownMenuContent>
      </DropdownMenu>
      {onDraw && <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="Draw observation area" disabled={unavailable}
        onClick={onDraw}><PencilRuler /></Button></TooltipTrigger><TooltipContent side="bottom">Draw observation area</TooltipContent></Tooltip>}
    </div>
  )
}
