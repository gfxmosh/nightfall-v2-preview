// Node 22+. Use only disposable accounts and a verified staging preview.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const { STAGING_REF: ref, STAGING_PUBLISHABLE_KEY: key, STAGING_PREVIEW_URL: preview,
  STAGING_RESEARCHER_A_EMAIL, STAGING_RESEARCHER_A_PASSWORD,
  STAGING_RESEARCHER_B_EMAIL, STAGING_RESEARCHER_B_PASSWORD } = process.env;
const origin = `https://${ref}.supabase.co`;
assert(/^[a-z0-9]{20}$/.test(ref ?? "") && ref !== "bqvkukpqrbvijhjuxyws", "Supply the isolated staging project ref.");
assert(key?.startsWith("sb_publishable_"), "Supply the staging publishable key.");
assert(preview && new URL(preview).protocol === "https:", "Supply the staging HTTPS preview URL.");
const request = (path, { method = "GET", body, token, type = "application/json" } = {}) => fetch(origin + path, {
  method, redirect: "error", headers: { apikey: key, "Content-Type": type, Prefer: "return=representation", ...(token && { Authorization: `Bearer ${token}` }) },
  body: body === undefined ? undefined : type === "application/json" ? JSON.stringify(body) : body,
});
async function success(path, options) {
  const response = await request(path, options);
  assert(response.ok, `${options?.method ?? "GET"} ${path.split("?")[0]} returned ${response.status}`);
  return response.json();
}
async function denied(path, options) {
  const response = await request(path, options);
  const storageDenial = response.status === 400 && path.startsWith("/storage/")
    && String((await response.json().catch(() => ({})))?.statusCode) === "403";
  assert(storageDenial || [401, 403].includes(response.status), `Expected denial, got ${response.status}`);
}

const page = await fetch(preview);
assert(page.ok && (await page.text()).includes(`"url":"${origin}"`), "Preview must point to the verified staging origin.");
const snapshot = await fetch(new URL("./data/osm.json", page.url));
assert(snapshot.ok && (await snapshot.json()).elements.length > 0, "Preview map snapshot missing.");
const rows = "/rest/v1/observations";
const colors = "/rest/v1/observation_researcher_colors";
assert((await success(rows + "?select=id,geometry,geometry_type&limit=1")).length, "No public observations.");
await success(colors + "?select=researcher_id,color&limit=1");
await denied("/rest/v1/research_members?select=user_id&limit=1");
await denied(rows, { method: "POST", body: {} });

const login = (email, password) => success("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } });
const [a, b] = await Promise.all([
  login(STAGING_RESEARCHER_A_EMAIL, STAGING_RESEARCHER_A_PASSWORD),
  login(STAGING_RESEARCHER_B_EMAIL, STAGING_RESEARCHER_B_PASSWORD),
]);
assert.notEqual(a.user.id, b.user.id);
const token = a.access_token;
const id = randomUUID();
const object = `${a.user.id}/${id}.png`;
const storage = "/storage/v1/object/observation-photos";
const publicPhoto = `${origin}/storage/v1/object/public/observation-photos/${object}`;
const filter = `${rows}?id=eq.${id}`;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9WlM9YQAAAAASUVORK5CYII=", "base64");
let uploaded = false;
let inserted = false;
try {
  await denied(`${storage}/${object}`, { method: "POST", token: b.access_token, body: png, type: "image/png" });
  await success(`${storage}/${object}`, { method: "POST", token, body: png, type: "image/png" });
  uploaded = true;
  await success(rows, { method: "POST", token, body: { id, user_id: a.user.id, site_name: "Disposable staging smoke test",
    observed_at: new Date().toISOString(), latitude: 52.5, longitude: 13.4, moving_people: 0, stationary_people: 0,
    geometry_type: "freehand", geometry: { type: "Polygon", coordinates: [[[13.4,52.5],[13.401,52.5],[13.401,52.501],[13.4,52.5]]] },
    photo_urls: [publicPhoto] } });
  inserted = true;
  assert.equal((await success(filter))[0].photo_urls[0], publicPhoto);
  assert((await success(`${colors}?researcher_id=eq.${a.user.id}`)).length === 1);
  const photo = await fetch(publicPhoto);
  assert(photo.ok && Buffer.from(await photo.arrayBuffer()).equals(png), "Anonymous photo bytes mismatch.");
  assert.deepEqual(await success(filter, { method: "PATCH", token: b.access_token, body: { notes: "must not apply" } }), []);
  assert.deepEqual(await success(filter, { method: "DELETE", token: b.access_token }), []);
  assert.equal((await success(filter, { method: "PATCH", token, body: { notes: "owner update" } }))[0].notes, "owner update");
} finally {
  try { if (inserted) assert.equal((await success(filter, { method: "DELETE", token })).length, 1); }
  finally { if (uploaded) await success(storage, { method: "DELETE", token, body: { prefixes: [object] } }); }
}
console.log("Passed: staging preview wiring, map snapshot, public reads, account privacy, geometry, colors, owner writes, cross-owner denial and photo upload/read/cleanup.");
