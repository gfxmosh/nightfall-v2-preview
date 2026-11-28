import { useState } from "react"
import { Camera, MapPin, Pencil, ScanLine, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { errorMessage, type DashboardBridge, type Observation } from "@/lib/dashboard"
import { areaLabel, researcherIdentity } from "@/lib/spatial"

export function ObservationDetails({ record, bridge, close, onEdit, onDraw }: {
  record: Observation
  bridge: DashboardBridge
  close: () => void
  onEdit: () => void
  onDraw: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const researcher = researcherIdentity(record)

  async function remove() {
    setDeleting(true)
    try {
      const message = await bridge.deleteObservation(record.id)
      if (message) toast.success(message)
      close()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !deleting) close() }}>
      <DialogContent className="dashboard-dialog details-dialog max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{record.site}</DialogTitle>
          <DialogDescription className="m-0">
            <span className="researcher-swatch mr-1.5 inline-block" style={{ background: researcher.color }} />
            {researcher.name} · {record.date} · {record.time} Berlin time
          </DialogDescription>
        </DialogHeader>
        {record.photos[0] && <div className="details-media">
          <img src={record.photos[0]} alt="Field photograph" onError={event => { if (event.currentTarget.parentElement) event.currentTarget.parentElement.hidden = true }} />
        </div>}
        <dl className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/50 p-3 text-sm">
          <div><dt>Moving people</dt><dd>{record.moving}</dd></div>
          <div><dt>Stationary people</dt><dd>{record.stationary}</dd></div>
          <div><dt>Illumination</dt><dd>{record.lux == null ? "Not measured" : `${record.lux} lux`}</dd></div>
          <div><dt>Weather</dt><dd>{record.weather || "Not recorded"}</dd></div>
          <div className="col-span-2"><dt>Location</dt><dd>{record.geometry ? areaLabel(record.geometry) : "Legacy point · no boundary recorded"}</dd></div>
        </dl>
        <div><h3 className="m-0 text-sm font-semibold">Field notes</h3><p className="mt-1 whitespace-pre-wrap break-words">{record.notes || "No notes recorded."}</p></div>
        {record.photos.length > 0 && <Button variant="outline" onClick={() => { close(); requestAnimationFrame(() => bridge.showPhotos(record.id)) }}>
          <Camera /> Open photo gallery ({record.photos.length})
        </Button>}
        {record.owned && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={onEdit}><Pencil /> Edit details</Button>
            <Button variant="outline" onClick={onDraw}>{record.geometry ? <ScanLine /> : <MapPin />}
              {record.geometry ? "Edit boundary" : "Draw area for this point"}
            </Button>
            <AlertDialog open={confirm} onOpenChange={open => { if (!deleting) setConfirm(open) }}>
              <AlertDialogTrigger asChild><Button variant="outline" className="text-destructive"><Trash2 /> Delete</Button></AlertDialogTrigger>
              <AlertDialogContent className="dashboard-dialog">
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete observation?</AlertDialogTitle>
                  <AlertDialogDescription>This permanently removes the observation and its associated photos.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
                  <Button variant="destructive" disabled={deleting} onClick={() => void remove()}>{deleting ? "Deleting…" : "Delete observation"}</Button>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
