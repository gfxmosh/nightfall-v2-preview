import { ThemeProvider } from "next-themes"
import { createRoot } from "react-dom/client"
import { Dashboard } from "@/components/dashboard/dashboard"
import { Toaster } from "@/components/ui/sonner"
import "./styles.css"

const root = document.getElementById("dashboard-root")
if (root && window.nightlifeDashboard) {
  document.documentElement.classList.add("dashboard-active")
  createRoot(root).render(
    <ThemeProvider attribute="class" defaultTheme="dark" storageKey="nightlife-theme">
      <Dashboard bridge={window.nightlifeDashboard} />
      <Toaster position="bottom-center" />
    </ThemeProvider>,
  )
}
