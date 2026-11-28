import { useEffect, useRef, useState } from "react"
import { Camera, ImageOff, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, LocateFixed, MapPin } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from "@/components/ui/carousel"
import type { Observation } from "@/lib/dashboard"
import { researcherIdentity } from "@/lib/spatial"

type Props = {
  records: Observation[]
  activeId: string | null
  onSelect: (record: Observation) => void
  onDetails: (record: Observation) => void
}

const options = {
  align: "start",
  containScroll: false,
  watchFocus: false,
  breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } },
} as const

export function ObservationCarousel({ records, activeId, onSelect, onDetails }: Props) {
  const [collapsed, setCollapsed] = useState(false)
  const [api, setApi] = useState<CarouselApi>()
  const selectedIndex = records.findIndex(record => record.id === activeId)
  const index = Math.max(0, selectedIndex)
  const syncing = useRef(false)
  const wheelAt = useRef(0)
  const values = useRef({ records, index, onSelect })
  values.current = { records, index, onSelect }

  useEffect(() => {
    if (!api || collapsed) return
    const select = () => {
      const current = values.current
      const target = api.selectedScrollSnap()
      if (!syncing.current && target !== current.index && current.records[target]) current.onSelect(current.records[target])
    }
    api.on("select", select)
    return () => { api.off("select", select) }
  }, [api, collapsed])

  useEffect(() => {
    if (!api || collapsed) return
    const sync = () => {
      syncing.current = true
      api.scrollTo(index)
      syncing.current = false
    }
    sync()
    api.on("reInit", sync)
    return () => { api.off("reInit", sync) }
  }, [api, records, index, collapsed])

  function step(direction: number) {
    const target = records[index + direction]
    if (target) onSelect(target)
  }

  return (
    <section className="observation-dock" aria-label="Floating observation cards" data-collapsed={collapsed}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <MapPin className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <h2 className="m-0 whitespace-nowrap text-sm font-semibold">Observations</h2>
          <span className="rounded-full bg-muted px-2 py-0.5 whitespace-nowrap text-xs tabular-nums text-muted-foreground" aria-live="polite">
            {records.length ? `${index + 1} / ${records.length}` : "0 / 0"}
          </span>
        </div>
        <div className="flex gap-0.5">
          <Button variant="ghost" size="icon-sm" aria-label="Previous observation" disabled={index === 0} onClick={() => step(-1)}><ChevronLeft /></Button>
          <Button variant="ghost" size="icon-sm" aria-label="Next observation" disabled={index >= records.length - 1} onClick={() => step(1)}><ChevronRight /></Button>
          <Button variant="outline" size="icon-sm" aria-label={collapsed ? "Expand observation cards" : "Collapse observation cards"}
            aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <ChevronUp /> : <ChevronDown />}</Button>
        </div>
      </div>
      {!collapsed && (!records.length ? <p className="m-0 pt-2 text-sm text-muted-foreground">No observations match these filters.</p> :
        <Carousel opts={options} setApi={setApi} aria-label="Research observations"
          onWheel={event => {
            if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) || Math.abs(event.deltaX) < 10) return
            if (performance.now() - wheelAt.current < 180) return
            wheelAt.current = performance.now()
            step(Math.sign(event.deltaX))
          }}>
          <CarouselContent className="observation-track">
            {records.map((record, position) => (
              <CarouselItem key={record.id} className="observation-slide" aria-label={`${position + 1} of ${records.length}`}>
                {Math.abs(position - index) <= 7 && <ObservationCard record={record} active={record.id === activeId}
                  onSelect={() => onSelect(record)} onDetails={() => onDetails(record)} />}
              </CarouselItem>
            ))}
          </CarouselContent>
        </Carousel>)}
    </section>
  )
}

function ObservationCard({ record, active, onSelect, onDetails }: {
  record: Observation; active: boolean; onSelect: () => void; onDetails: () => void
}) {
  const researcher = researcherIdentity(record)
  const initials = record.author?.trim().split(/\s+/).slice(0, 2).map(name => name[0]).join("").toLocaleUpperCase() || "R"
  return (
    <Card className="spatial-card" data-selected={active}>
      <div className="observation-thumbnail">
        <ImageOff aria-hidden="true" className="size-5" />
        {record.photos[0] && <img src={record.photos[0]} alt="" loading="lazy" decoding="async" draggable={false}
          onError={event => { event.currentTarget.hidden = true }} />}
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] content-center gap-1">
        <button type="button" data-slot="observation-focus" className="observation-focus" onClick={onSelect}
          aria-current={active ? "true" : undefined} aria-label={`Focus map on ${record.site}`}>
          <span className="min-w-0 truncate">{record.site}</span><LocateFixed aria-hidden="true" className="size-3.5 shrink-0" />
        </button>
        <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <Avatar aria-hidden="true" size="sm" className="border-2" style={{ borderColor: researcher.color }}>
            {record.authorAvatar && <AvatarImage src={record.authorAvatar} alt="" referrerPolicy="no-referrer" />}
            <AvatarFallback className="bg-secondary text-[0.625rem] font-semibold text-secondary-foreground">{initials}</AvatarFallback>
          </Avatar>
          <span className="truncate font-medium text-foreground">{researcher.name}</span>
        </div>
        <p className="m-0 truncate text-xs text-muted-foreground">{record.date} · {record.time}</p>
        <p className="m-0 truncate text-xs">{record.notes?.trim() || `${record.moving} moving · ${record.stationary} stationary`}</p>
        <div className="flex items-center justify-between gap-1">
          <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground"><Camera aria-hidden="true" className="size-3" />{record.photos.length}</span>
          <Button size="sm" variant="ghost" className="relative z-10 h-7 shrink-0 px-1.5 text-xs font-semibold text-primary" onClick={onDetails}>View details</Button>
        </div>
      </div>
    </Card>
  )
}
