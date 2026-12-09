// Cloudflare Worker : intermédiaire entre le site et GitHub.
// Le token GitHub reste ici (secret Cloudflare), jamais dans la page publique.
//
// Variables à définir dans Cloudflare (Settings > Variables and Secrets) :
//   GITHUB_TOKEN  (secret)  token GitHub avec accès "Contents: Read and write" à ce seul dépôt
//   APP_PASSWORD  (secret)  mot de passe de l'équipe (ex : Lipsheim)
//   GITHUB_REPO   (texte)   Ershad-QR/inventaire-qr
//   ALLOWED_ORIGIN (texte)  https://ershad-qr.github.io
const FILE = "inventaire.json";

function cors(env, extra = {}) {
  return {
    "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "https://ershad-qr.github.io",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json; charset=utf-8",
    ...extra,
  };
}
const json = (env, obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: cors(env) });

const gh = (env, path, init = {}) =>
  fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "inventaire-qr-worker",
      ...(init.headers || {}),
    },
  });

const decode = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), c => c.charCodeAt(0)));
const encode = str => { const bytes = new TextEncoder().encode(str); let s = ""; bytes.forEach(b => (s += String.fromCharCode(b))); return btoa(s); };

async function readDb(env) {
  const r = await gh(env, `contents/${FILE}`);
  if (r.status === 404) return { db: {}, sha: null };
  if (!r.ok) throw new Error("github " + r.status);
  const d = await r.json();
  return { db: JSON.parse(decode(d.content)), sha: d.sha };
}

const clean = (v, max) => String(v ?? "").trim().slice(0, max);

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(env) });
    const url = new URL(request.url);
    try {
      if (request.method === "GET" && url.pathname === "/data") {
        return json(env, { db: (await readDb(env)).db });
      }
      if (request.method === "POST" && url.pathname === "/save") {
        const body = await request.json();
        if (clean(body.password, 100).toLowerCase() !== String(env.APP_PASSWORD).toLowerCase())
          return json(env, { error: "Mot de passe incorrect" }, 401);
        const id = clean(body.id, 20).toUpperCase();
        if (!/^QR\d{3,6}$/.test(id)) return json(env, { error: "Identifiant invalide" }, 400);
        const nom = clean(body.nom, 120), emp = clean(body.emplacement, 120), par = clean(body.modifiePar, 80);
        if (!nom || !emp || !par) return json(env, { error: "Champs obligatoires manquants" }, 400);

        // Lecture + écriture, avec une nouvelle tentative si quelqu'un a modifié le fichier entre-temps
        for (let essai = 0; essai < 3; essai++) {
          const { db, sha } = await readDb(env);
          const item = {
            QR_ID: id, Nom_Appareil: nom, Emplacement: emp, Modifie_Par: par,
            Commentaire: clean(body.commentaire, 500),
            Date_MAJ: new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" }),
          };
          db[id] = item;
          const put = await gh(env, `contents/${FILE}`, {
            method: "PUT",
            body: JSON.stringify({ message: "MAJ " + id, content: encode(JSON.stringify(db, null, 2)), ...(sha ? { sha } : {}) }),
          });
          if (put.ok) return json(env, { ok: true, item, db });
          if (put.status !== 409 && put.status !== 422) return json(env, { error: "GitHub " + put.status }, 502);
        }
        return json(env, { error: "Conflit, réessayez" }, 409);
      }
      return json(env, { error: "Not found" }, 404);
    } catch (e) {
      return json(env, { error: "Erreur serveur" }, 500);
    }
  },
};
