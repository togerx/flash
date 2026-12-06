/*
 * Images des cartes : guérir un cache empoisonné.
 *
 * Le service worker garde les images (Firebase Storage) en « cache d'abord »
 * pendant 60 jours. Une balise <img> charge une image sans CORS : la réponse
 * est OPAQUE (statut 0), si bien qu'une ERREUR (Storage bloqué, quota, panne…)
 * ressemble à une image valide et finit en cache — puis est resservie pendant
 * des semaines, même une fois le serveur réparé. C'est arrivé lors du blocage
 * de Storage (projet repassé en offre gratuite) : les images restaient cassées
 * après le retour en Blaze.
 *
 * Deux parades :
 *   1. le cache porte un nouveau nom (voir vite.config.js) et l'ancien est
 *      supprimé au démarrage ;
 *   2. une image Storage qui échoue est retirée du cache puis rechargée UNE fois
 *      (paramètre de relance, ignoré par Storage) : le service worker refait
 *      alors la requête au réseau et met en cache la bonne réponse.
 */

export const IMAGE_CACHE = "images-cartes-v2";
export const LEGACY_IMAGE_CACHES = ["images-cartes"];
const RETRY_PARAM = "_retry";

/* Image servie par Firebase Storage ? (seules celles-là passent par le cache). */
export const isStorageImage = (src) => typeof src === "string" && src.startsWith("https://firebasestorage.googleapis.com/");

/* Déjà relancée une fois : on ne boucle pas sur une image vraiment absente. */
export const isRetried = (src) => {
  try { return new URL(src).searchParams.has(RETRY_PARAM); } catch { return false; }
};

/* URL de relance : même image, clé de cache différente. */
export function retryUrl(src) {
  const u = new URL(src);
  u.searchParams.set(RETRY_PARAM, "1");
  return u.toString();
}

/* URL d'origine (sans le paramètre de relance), telle qu'enregistrée en cache. */
export function originalUrl(src) {
  const u = new URL(src);
  u.searchParams.delete(RETRY_PARAM);
  return u.toString();
}

async function forget(src) {
  if (typeof caches === "undefined") return;
  await Promise.all([IMAGE_CACHE, ...LEGACY_IMAGE_CACHES].map(async (name) => {
    const cache = await caches.open(name);
    await cache.delete(src, { ignoreVary: true });
  }));
}

/* À appeler une fois au démarrage. */
export function installImageHealing() {
  if (typeof window === "undefined") return;
  // 1. L'ancien cache, possiblement empoisonné, disparaît.
  if (typeof caches !== "undefined") {
    LEGACY_IMAGE_CACHES.forEach((name) => caches.delete(name).catch(() => {}));
  }
  // 2. Les erreurs d'image ne remontent pas : on les capte à la descente.
  window.addEventListener("error", (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement)) return;
    const src = img.currentSrc || img.src;
    if (!isStorageImage(src) || isRetried(src)) return;
    forget(originalUrl(src)).finally(() => { img.src = retryUrl(src); });
  }, true);
}
