// Loaded after the static explorer scripts by Vite. The static Pages entry
// retains its existing observation list and point rendering.
(() => {
  let session = null
  let spatial = null
  let isDrawing = false
  let spatialAvailable = false
  let colorLookup
  let colors = new Map()
  let cache

  const changed = () => document.dispatchEvent(new Event("nightlife:observations"))
  function loadColors() {
    if (!client || colorLookup) return
    colorLookup = client.from("observation_researcher_colors").select("researcher_id,color").then(({ data, error }) => {
      spatialAvailable = !error
      if (!error) colors = new Map((data ?? []).map(row => [row.researcher_id, row.color]))
      changed()
    }).catch(() => {}).finally(() => { colorLookup = null })
  }

  const refreshExplorer = refresh
  refresh = async () => {
    await refreshExplorer()
    if (observations.some(row => row.user_id && !colors.has(row.user_id))) loadColors()
  }
  const applyExplorerSession = applySession
  applySession = async (nextSession) => {
    if (session?.user.id !== nextSession?.user.id) spatial = null
    session = nextSession
    loadColors()
    return applyExplorerSession(nextSession)
  }

  function profileAvatar() {
    const value = session?.user.user_metadata?.avatar_url
    if (typeof value !== "string") return undefined
    try {
      const url = new URL(value)
      if (url.protocol === "https:" && !url.username && !url.password) return url.href
    } catch { /* No valid profile image. */ }
  }

  function readRecords() {
    if (cache?.rows === observations && cache.colors === colors && cache.member === member && cache.session === session) return cache.records
    const profile = session?.user.user_metadata
    const name = member?.display_name || (typeof profile?.full_name === "string" ? profile.full_name : null)
    const avatar = profileAvatar()
    const records = observations.map(row => ({
      id: row.id,
      site: row.site_name,
      ...localParts(row.observed_at),
      researcherId: row.user_id || "unassigned",
      author: row.user_id === session?.user.id ? name : null,
      authorAvatar: row.user_id === session?.user.id ? avatar : undefined,
      assignedColor: colors.get(row.user_id),
      moving: row.moving_people,
      stationary: row.stationary_people,
      lux: row.light_intensity,
      weather: row.weather,
      notes: row.notes,
      photos: photoList(row),
      coordinates: [row.longitude, row.latitude],
      geometry: row.geometry ?? null,
      geometryType: row.geometry_type ?? null,
      owned: member?.role === "researcher" && row.user_id === member.user_id,
    }))
    cache = { rows: observations, colors, member, session, records }
    return records
  }

  window.nightlifeDashboard = {
    read() {
      const inputs = [...$("layers").querySelectorAll("input")]
      const ready = Boolean($("fit").onclick)
      return {
        ready,
        layers: Object.entries(groups).map(([id, [name, color]], index) => ({
          id, name, color, count: counts[id]?.textContent ?? "—",
          visible: inputs[index]?.checked ?? true,
        })),
        radius: $("radius").value,
        mapStatus: $("status").textContent,
        view: $("view").textContent,
        account: session ? {
          name: member?.display_name || session.user.email || "Account",
          email: session.user.email || "",
          role: member?.role || "Visitor",
          avatar: profileAvatar(),
        } : null,
        canResearch: Boolean(session && member?.role === "researcher"),
        publicStatus: $("publicstatus").textContent,
        spatialAvailable,
        records: ready ? readRecords() : [],
      }
    },
    map: () => map,
    subscribe(update) {
      const observer = new MutationObserver(update)
      for (const id of ["layers", "status", "publicstatus", "view", "authstatus", "field"]) {
        observer.observe($(id), { childList: true, subtree: true, characterData: true, attributes: true })
      }
      document.addEventListener("nightlife:observations", update)
      return () => {
        observer.disconnect()
        document.removeEventListener("nightlife:observations", update)
      }
    },
    resize: () => map?.resize(),
    toggleLayer(index, visible) {
      const input = $("layers").querySelectorAll("input")[index]
      if (!input) return
      input.checked = visible
      input.dispatchEvent(new Event("change"))
    },
    select(id, value) {
      $(id).value = value
      $(id).dispatchEvent(new Event("change"))
    },
    click: (id) => $(id).click(),
    async signIn(email, password) {
      if (!client) throw Error("Sign-in is unavailable until the explorer connects.")
      const { error } = await client.auth.signInWithPassword({ email, password })
      if (error) throw error
    },
    async signOut() {
      const { error } = await client.auth.signOut()
      if (error) throw error
    },
    editorBusy: () => !$("field").hidden && $("saveobs").disabled,
    startObservation() {
      spatial = null
      resetForm()
      $("savestatus").textContent = ""
    },
    editObservation(id) {
      const row = observations.find(item => item.id === id)
      if (!row || member?.role !== "researcher" || row.user_id !== member.user_id) return
      spatial = null
      $("savestatus").textContent = ""
      editObs(row)
      selectedMarker?.remove()
    },
    stageArea(draft, coordinate) {
      if (member?.role !== "researcher") return
      spatial = draft
      if (!editing) obsPoint = coordinate
    },
    observationFields() {
      if (!spatial && !editing) throw Error("Draw an area before saving an observation.")
      if (!spatial) return {}
      if (!spatialAvailable) throw Error("Spatial saving is unavailable until the reviewed database migration is applied.")
      const ring = spatial.geometry?.coordinates?.[0]
      if (spatial.geometry?.type !== "Polygon" || spatial.geometry.coordinates.length !== 1 ||
          !Array.isArray(ring) || ring.length < 4 || ring.length > 2049 ||
          !ring.every(point => Array.isArray(point) && point.length === 2 &&
              Number.isFinite(point[0]) && Math.abs(point[0]) <= 180 &&
              Number.isFinite(point[1]) && Math.abs(point[1]) <= 85.051129) ||
          ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) {
        throw Error("Draw a valid closed boundary with no more than 2,048 vertices before saving.")
      }
      return { geometry: spatial.geometry, geometry_type: spatial.kind }
    },
    showPhotos(id) {
      const row = observations.find(item => item.id === id)
      if (row) showGallery(row)
    },
    async deleteObservation(id) {
      const row = observations.find(item => item.id === id)
      if (row) return deleteObs(row, true)
    },
    attachEditorEvents({ onSaved, onCancel }) {
      const cancel = $("cancelobs")
      const status = $("savestatus")
      const guardCancel = event => {
        if (window.nightlifeDashboard.editorBusy()) event.stopImmediatePropagation()
      }
      cancel.addEventListener("click", guardCancel, true)
      cancel.addEventListener("click", onCancel)
      const observer = new MutationObserver(() => {
        if (status.textContent.startsWith("Observation saved successfully")) {
          spatial = null
          onSaved()
        }
      })
      observer.observe(status, { childList: true, characterData: true, subtree: true })
      return () => {
        cancel.removeEventListener("click", guardCancel, true)
        cancel.removeEventListener("click", onCancel)
        observer.disconnect()
      }
    },
    selectMapCenter() {
      const point = map.getCenter()
      map.fire("click", { lngLat: point, point: map.project(point) })
    },
    cancelLocation() {
      pending = false
      $("status").textContent = loaded ? "" : "No expanded-area inventory loaded yet."
    },
    isDrawing: () => isDrawing,
    setDrawing(drawing) {
      isDrawing = drawing
      if (drawing && pending) window.nightlifeDashboard.cancelLocation()
    },
  }

  map?.on("load", () => {
    map.setLayoutProperty("observations", "visibility", "none")
    map.removeControl(legacyNavigation)
  })
})()
