import { PencilLine, RotateCcw, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAreaDrawing } from "@/hooks/use-area-drawing"
import type { DraftArea } from "@/lib/dashboard"
import { areaLabel } from "@/lib/spatial"
import type { Map as MapLibreMap } from "maplibre-gl"

export function DrawingTools({ map, original, cancel, accept }: {
  map: MapLibreMap
  original?: DraftArea
  cancel: () => void
  accept: (draft: DraftArea) => void
}) {
  const { draft, canUndo, error, redraw, undo } = useAreaDrawing(map, true, original)

  return (
    <section className="drawing-panel" aria-label="Draw observation boundary">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <PencilLine aria-hidden="true" className="size-4 text-primary" />
        {original ? "Edit observation area" : "Draw observation area"}
      </h2>
      <p className="my-2 text-sm text-muted-foreground" role="status">
        {error || (draft
          ? `${areaLabel(draft.geometry)} · Drag handles to refine the boundary.`
          : "Trace the boundary in one stroke. Release to close the area.")}
      </p>
      <div className="flex flex-wrap gap-1.5">
        <Button variant="outline" size="sm" disabled={!canUndo} onClick={undo}><Undo2 /> Undo</Button>
        <Button variant="outline" size="sm" onClick={redraw}><RotateCcw /> Redraw</Button>
        <Button variant="ghost" size="sm" onClick={cancel}>Cancel</Button>
        <Button size="sm" disabled={!draft} onClick={() => draft && accept(draft)}>Confirm Area</Button>
      </div>
    </section>
  )
}
