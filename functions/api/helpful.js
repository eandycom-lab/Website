// Hilfreich-Zähler für Blogartikel.
//
// Bindings (Cloudflare Pages → Settings → Bindings):
//   HELPFUL_DB  D1-Datenbank „sysai-helpful-db“ (Pflicht), Schema: migrations/helpful/0001_helpful.sql
//   HELPFUL_KV  alter KV-Namespace (optional, nur noch zum einmaligen Übernehmen alter Zählerstände)
//
// Slug-Format kommt aus ShareButtons.astro: /blog/<id>/ → "blog_<id>".

const SLUG_RE = /^blog_[a-z0-9-]{1,120}$/;
const TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const NO_STORE = { "Cache-Control": "no-store" };

// Gültige Slugs kommen aus /helpful-slugs.json (beim Build erzeugt), pro Isolate gecacht.
// Nicht über den Status von /blog/<id>/ prüfen: ohne 404-Seite liefert Pages dort immer 200.
let slugSet = null;
let slugSetAt = 0;

function json(data, status = 200) {
  return Response.json(data, { status, headers: NO_STORE });
}

async function knownSlugs(request, env) {
  if (!slugSet || Date.now() - slugSetAt > 5 * 60 * 1000) {
    const res = await env.ASSETS.fetch(new URL("/helpful-slugs.json", request.url));
    if (!res.ok) throw new Error(`helpful-slugs.json: ${res.status}`);
    slugSet = new Set(await res.json());
    slugSetAt = Date.now();
  }
  return slugSet;
}

async function validSlug(request, env) {
  const slug = new URL(request.url).searchParams.get("slug") || "";
  if (!SLUG_RE.test(slug)) return null;
  return (await knownSlugs(request, env)).has(slug) ? slug : null;
}

// Legt die Zeile an, falls sie fehlt, und übernimmt dabei einmalig den alten KV-Stand.
async function ensureRow(env, slug) {
  const row = await env.HELPFUL_DB.prepare("SELECT count FROM helpful_counts WHERE slug = ?")
    .bind(slug)
    .first();
  if (row) return row.count;

  let seed = 0;
  if (env.HELPFUL_KV) {
    const old = parseInt((await env.HELPFUL_KV.get(`helpful:${slug}`)) || "0", 10);
    if (Number.isFinite(old) && old > 0) seed = old;
  }
  await env.HELPFUL_DB.prepare("INSERT OR IGNORE INTO helpful_counts (slug, count) VALUES (?, ?)")
    .bind(slug, seed)
    .run();
  return seed;
}

async function readCount(env, slug) {
  const row = await env.HELPFUL_DB.prepare("SELECT count FROM helpful_counts WHERE slug = ?")
    .bind(slug)
    .first();
  return row ? row.count : 0;
}

export async function onRequestGet({ request, env }) {
  if (!env.HELPFUL_DB) return json({ count: 0 }, 503);
  try {
    const slug = await validSlug(request, env);
    if (!slug) return json({ count: 0 }, 404);
    return json({ count: await ensureRow(env, slug) });
  } catch {
    return json({ count: 0 }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env.HELPFUL_DB) return json({ error: "unavailable" }, 503);

  // Nur JSON von der eigenen Seite. Blockt Formular-POSTs von fremden Seiten.
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "forbidden" }, 403);
  if (!(request.headers.get("Content-Type") || "").startsWith("application/json")) {
    return json({ error: "unsupported media type" }, 415);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad request" }, 400);
  }
  const action = body?.action;
  if (action !== "like" && action !== "unlike") return json({ error: "bad request" }, 400);

  try {
    const slug = await validSlug(request, env);
    if (!slug) return json({ error: "not found" }, 404);
    await ensureRow(env, slug);

    if (action === "like") {
      const token = crypto.randomUUID();
      // batch läuft als eine Transaktion: Vote und Zähler gehen nur gemeinsam durch.
      const [, upd] = await env.HELPFUL_DB.batch([
        env.HELPFUL_DB.prepare("INSERT INTO helpful_votes (token, slug) VALUES (?, ?)").bind(token, slug),
        env.HELPFUL_DB.prepare(
          "UPDATE helpful_counts SET count = count + 1 WHERE slug = ? RETURNING count"
        ).bind(slug),
      ]);
      return json({ count: upd.results[0].count, token });
    }

    // unlike: nur mit gültigem eigenem Token, sonst bleibt der Zähler unverändert.
    const token = typeof body.token === "string" ? body.token : "";
    if (TOKEN_RE.test(token)) {
      const del = await env.HELPFUL_DB.prepare(
        "DELETE FROM helpful_votes WHERE token = ? AND slug = ? RETURNING token"
      )
        .bind(token, slug)
        .all();
      if (del.results.length === 1) {
        const row = await env.HELPFUL_DB.prepare(
          "UPDATE helpful_counts SET count = MAX(count - 1, 0) WHERE slug = ? RETURNING count"
        )
          .bind(slug)
          .first();
        return json({ count: row.count });
      }
    }
    return json({ count: await readCount(env, slug) });
  } catch {
    return json({ error: "unavailable" }, 503);
  }
}
