import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import { Switch } from "@/components/ui/switch"

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const dark = resolvedTheme === "dark"

  return (
    <div className="flex items-center justify-end gap-1.5 rounded-full bg-muted px-2 py-1.5 text-muted-foreground">
      <Sun aria-hidden="true" className="hidden size-4 sm:block" />
      <Switch
        aria-label="Dark theme"
        checked={dark}
        onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
      />
      <Moon aria-hidden="true" className="hidden size-4 sm:block" />
    </div>
  )
}
