import { useRef, useState, type RefObject, type SubmitEvent } from "react"
import { ChevronDown, LogIn, LogOut, Orbit, Plus, Settings, Download, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { ThemeToggle } from "@/components/theme-toggle"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar"
import { errorMessage, type DashboardBridge, type DashboardState } from "@/lib/dashboard"

export function DashboardHeader({ account, bridge, addButton, onCreate, createDisabled }: {
  account: DashboardState["account"]
  bridge: DashboardBridge
  addButton: RefObject<HTMLButtonElement | null>
  onCreate?: () => void
  createDisabled: boolean
}) {
  const { isMobile, open, openMobile } = useSidebar()
  const accountButton = useRef<HTMLButtonElement>(null)
  const [signInOpen, setSignInOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function signIn(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError("")
    try {
      await bridge.signIn(String(form.get("email")).trim(), String(form.get("password")))
      setSignInOpen(false)
    } catch (reason) {
      setError(errorMessage(reason))
    } finally {
      setBusy(false)
    }
  }

  return (
    <header className="dashboard-header">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <SidebarTrigger aria-label="Toggle explorer sidebar" aria-expanded={isMobile ? openMobile : open} />
        <span className="brand-icon"><Orbit aria-hidden="true" className="size-5" /></span>
        <h1 className="brand-title">Nightlife <span>Urban Explorer</span></h1>
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:gap-4">
        {onCreate && <Button ref={addButton} size="sm" disabled={createDisabled} onClick={onCreate}
          className="workspace-create" aria-label="New observation"><Plus /><span className="hidden sm:inline">New observation</span></Button>}
        <ThemeToggle />
        {account ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button ref={accountButton} variant="ghost" className="gap-2 px-1 sm:px-2" aria-label="Account menu">
                <Avatar className="account-avatar">{account.avatar && <AvatarImage src={account.avatar} alt="" referrerPolicy="no-referrer" />}<AvatarFallback className="bg-accent text-accent-foreground">
                  {account.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase()}
                </AvatarFallback></Avatar>
                <ChevronDown className="hidden text-muted-foreground sm:block" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              <DropdownMenuLabel>{account.name}<span className="block font-normal text-muted-foreground capitalize">{account.role}</span></DropdownMenuLabel>
              <DropdownMenuSeparator />
              {onCreate && <>
                <DropdownMenuItem onSelect={() => bridge.click("refreshobs")}><RefreshCw /> Refresh observations</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => bridge.click("exportobs")}><Download /> Export observations</DropdownMenuItem>
                <DropdownMenuSeparator />
              </>}
              <DropdownMenuItem onSelect={() => setSettingsOpen(true)}><Settings /> Account settings</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void bridge.signOut().catch(reason => toast.error(errorMessage(reason)))}><LogOut /> Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Dialog open={signInOpen} onOpenChange={open => { setSignInOpen(open); setError("") }}>
            <DialogTrigger asChild><Button size="sm"><LogIn aria-hidden="true" /> Sign in</Button></DialogTrigger>
            <DialogContent className="dashboard-dialog">
              <DialogHeader>
                <DialogTitle>Sign in</DialogTitle>
                <DialogDescription>Use your research team account to contribute field observations.</DialogDescription>
              </DialogHeader>
              <form className="grid gap-4" onSubmit={signIn}>
                <label className="grid gap-1.5 text-sm">Email<Input name="email" type="email" autoComplete="username" required /></label>
                <label className="grid gap-1.5 text-sm">Password<Input name="password" type="password" autoComplete="current-password" required /></label>
                {error && <p role="alert" className="m-0 text-sm text-destructive">{error}</p>}
                <Button type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>
      {account && (
        <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
          <DialogContent className="dashboard-dialog" onCloseAutoFocus={event => { event.preventDefault(); accountButton.current?.focus() }}>
            <DialogHeader><DialogTitle>Account settings</DialogTitle><DialogDescription>Profile and display preferences</DialogDescription></DialogHeader>
            <dl className="grid gap-3 text-sm">
              <div><dt className="text-muted-foreground">Name</dt><dd className="m-0 font-medium">{account.name}</dd></div>
              <div><dt className="text-muted-foreground">Email</dt><dd className="m-0 font-medium">{account.email}</dd></div>
              <div><dt className="text-muted-foreground">Role</dt><dd className="m-0 font-medium capitalize">{account.role}</dd></div>
            </dl>
            <div className="flex items-center justify-between border-t pt-3 text-sm">Appearance <ThemeToggle /></div>
          </DialogContent>
        </Dialog>
      )}
    </header>
  )
}
