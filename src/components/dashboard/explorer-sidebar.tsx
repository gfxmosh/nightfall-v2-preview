import { Crosshair, Layers3, MapPin, Filter, X } from "lucide-react"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sidebar, SidebarContent, SidebarHeader, useSidebar } from "@/components/ui/sidebar"
import { Switch } from "@/components/ui/switch"
import type { DashboardBridge, DashboardState } from "@/lib/dashboard"

export type ResearchFilters = { researcher: string; date: string; time: string }
export type ResearcherOption = { id: string; name: string; color: string }

type Props = {
  state: DashboardState
  bridge: DashboardBridge
  sync: () => void
  filters: ResearchFilters
  researchers: ResearcherOption[]
  onFilters: (filters: ResearchFilters) => void
  onPickCampus: () => void
}

export function ExplorerSidebar({ state, bridge, sync, filters, researchers, onFilters, onPickCampus }: Props) {
  const { isMobile, open, setOpenMobile } = useSidebar()
  const closeMobile = () => { if (isMobile) setOpenMobile(false) }

  return (
    <Sidebar inert={!isMobile && !open} aria-label="Explorer controls">
      <SidebarHeader className="explorer-heading">
        <div>
          <p className="section-kicker">Research workspace</p>
          <h2 className="m-0 text-lg font-semibold tracking-tight">Berlin fieldwork</h2>
        </div>
        {isMobile && <Button variant="ghost" size="icon-sm" aria-label="Close explorer sidebar" onClick={closeMobile}><X /></Button>}
      </SidebarHeader>
      <SidebarContent className="explorer-content">
        <section className="study-section" aria-labelledby="study-title">
          <h3 id="study-title" className="flex items-center gap-2 text-sm font-semibold"><Crosshair className="size-4 text-primary" /> Study area</h3>
          <Select value={state.radius} disabled={!state.ready} onValueChange={value => { bridge.select("radius", value); sync() }}>
            <SelectTrigger aria-label="Study radius" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="2000">2 km radius</SelectItem><SelectItem value="1000">1 km radius</SelectItem></SelectContent>
          </Select>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" disabled={!state.ready} onClick={() => { closeMobile(); onPickCampus() }}><MapPin /> Set centre</Button>
            <Button variant="outline" size="sm" disabled={!state.ready} onClick={() => { closeMobile(); bridge.click("fit") }}><Crosshair /> Fit area</Button>
          </div>
        </section>

        <Accordion type="multiple" defaultValue={["layers", "filters"]}>
          <AccordionItem value="layers">
            <AccordionTrigger className="section-trigger"><span><Layers3 className="size-4 text-primary" /></span><span className="flex-1">Map layers</span></AccordionTrigger>
            <AccordionContent>
              <div className="layer-list">
                {state.layers.map((layer, index) => (
                  <div key={layer.id} className="layer-row">
                    <span className="layer-dot" style={{ background: layer.color }} />
                    <span className="flex-1">{layer.name}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{layer.count}</span>
                    <Switch aria-label={layer.name} size="sm" disabled={!state.ready} checked={layer.visible}
                      onCheckedChange={visible => { bridge.toggleLayer(index, visible); sync() }} />
                  </div>
                ))}
              </div>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="filters">
            <AccordionTrigger className="section-trigger"><span><Filter className="size-4 text-primary" /></span><span className="flex-1">Research filters</span></AccordionTrigger>
            <AccordionContent className="grid gap-2">
              <label className="grid gap-1 p-0 text-xs text-muted-foreground">
                Researcher
                <Select value={filters.researcher} onValueChange={researcher => onFilters({ ...filters, researcher })}>
                  <SelectTrigger className="w-full" aria-label="Researcher filter"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All researchers</SelectItem>
                    {researchers.map(researcher => <SelectItem key={researcher.id} value={researcher.id}>
                      <span className="researcher-swatch" style={{ background: researcher.color }} />{researcher.name}
                    </SelectItem>)}
                  </SelectContent>
                </Select>
              </label>
              <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-2">
                <label className="min-w-0 p-0 text-xs text-muted-foreground">Date
                  <Input className="mt-1 min-w-0 px-1.5 text-xs" type="date" value={filters.date}
                    onChange={event => onFilters({ ...filters, date: event.target.value })} />
                </label>
                <label className="min-w-0 p-0 text-xs text-muted-foreground">Berlin time
                  <Input className="mt-1 min-w-0 px-1.5 text-xs" type="time" value={filters.time}
                    onChange={event => onFilters({ ...filters, time: event.target.value })} />
                </label>
              </div>
              {(filters.researcher !== "all" || filters.date || filters.time) && <Button size="sm" variant="ghost"
                className="justify-self-start" onClick={() => onFilters({ researcher: "all", date: "", time: "" })}>Clear filters</Button>}
              {state.publicStatus && <p role="status" className="m-0 text-xs text-muted-foreground">{state.publicStatus}</p>}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </SidebarContent>
    </Sidebar>
  )
}
