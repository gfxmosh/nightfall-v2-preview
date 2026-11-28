import { readFileSync } from "node:fs"
import { fileURLToPath, URL } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_SUPABASE_")
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = env
  let projectConfig = ""
  if (url || key || mode === "staging") {
    const parsed = url ? URL.parse(url) : null
    if (!parsed || parsed.protocol !== "https:" || parsed.origin !== url?.replace(/\/$/, "") ||
        !key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
      throw Error("Set both VITE_SUPABASE_URL (HTTPS project origin) and VITE_SUPABASE_PUBLISHABLE_KEY (sb_publishable_) for staging.")
    }
    projectConfig = `<script>window.nightlifeSupabaseConfig=${JSON.stringify({ url: parsed.origin, key })}</script>`
  }

  return {
    base: "./",
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: "nightlife-legacy-entry",
        transformIndexHtml: {
          order: "pre",
          handler(html) {
            const bridge = readFileSync(new URL("./src/lib/dashboard-bridge.js", import.meta.url), "utf8")
            return html.replace("<script>", () => projectConfig + "<script>").replace("<style>", "<style>@layer legacy {").replace("</style>", "}</style>")
              .replace("</html>", `<div id="dashboard-root"></div>
  <script>${bridge}</script>
  <script type="module" src="/src/main.tsx"></script></html>`)
          },
        },
        generateBundle() {
          this.emitFile({
            type: "asset",
            fileName: "data/osm.json",
            source: readFileSync(new URL("./data/osm.json", import.meta.url)),
          })
        },
      },
    ],
  }
})
