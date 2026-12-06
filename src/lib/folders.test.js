import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

globalThis.__listens = [];

// Le module ouvre Firebase à l'import : on remplace ce qui touche au réseau.
vi.mock("../firebase", () => ({ db: {} }));
vi.mock("firebase/firestore", () => ({
  doc: () => ({}),
  // Chaque écoute ouverte est consignée : le test déclenche lui-même données et erreurs.
  onSnapshot: (_ref, next, err) => { const h = { next, err, unsub: vi.fn() }; globalThis.__listens.push(h); return h.unsub; },
  setDoc: async () => {}, updateDoc: async () => {},
  arrayUnion: (x) => x, arrayRemove: (x) => x,
}));

const { retryDelay, cachedUserPrefs, tagsOf, watchUserPrefs } = await import("./folders");

describe("retryDelay", () => {
  it("double à chaque échec, à partir de 2 s", () => {
    expect(retryDelay(0)).toBe(2_000);
    expect(retryDelay(1)).toBe(4_000);
    expect(retryDelay(2)).toBe(8_000);
  });
  it("plafonne à une minute, et tolère un compteur négatif", () => {
    expect(retryDelay(10)).toBe(60_000);
    expect(retryDelay(-3)).toBe(2_000);
  });
});

describe("cachedUserPrefs / tagsOf", () => {
  it("renvoie une forme complète vide tant que rien n'a été reçu", () => {
    expect(cachedUserPrefs("inconnu")).toEqual({ folders: [], deckTags: {} });
  });
  it("tagsOf tolère l'absence de clé", () => {
    expect(tagsOf({ a: ["f1"] }, "a")).toEqual(["f1"]);
    expect(tagsOf({}, "b")).toEqual([]);
    expect(tagsOf(undefined, "b")).toEqual([]);
  });
});

describe("watchUserPrefs", () => {
  beforeEach(() => { globalThis.__listens = []; vi.useFakeTimers(); vi.spyOn(console, "warn").mockImplementation(() => {}); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
  const snap = (data) => ({ data: () => data });

  it("transmet les dossiers reçus et les garde en mémoire pour le prochain affichage", () => {
    const cb = vi.fn();
    const stop = watchUserPrefs("u1", cb);
    globalThis.__listens[0].next(snap({ folders: [{ id: "f", name: "Algèbre" }] }));
    expect(cb).toHaveBeenLastCalledWith({ folders: [{ id: "f", name: "Algèbre" }], deckTags: {} });
    expect(cachedUserPrefs("u1").folders).toHaveLength(1);
    stop();
  });

  it("après une erreur : n'efface pas les dossiers, relance l'écoute après un délai", () => {
    const cb = vi.fn();
    const stop = watchUserPrefs("u2", cb);
    globalThis.__listens[0].next(snap({ folders: [{ id: "f", name: "X" }] }));
    cb.mockClear();
    globalThis.__listens[0].err({ code: "permission-denied" });
    expect(cb).not.toHaveBeenCalled();                    // rien d'effacé à l'écran
    expect(globalThis.__listens).toHaveLength(1);
    vi.advanceTimersByTime(retryDelay(0));
    expect(globalThis.__listens).toHaveLength(2);         // écoute relancée
    expect(console.warn).toHaveBeenCalled();              // refus des règles signalé
    stop();
  });

  it("arrêtée, elle ne se relance plus et ferme l'écoute en cours", () => {
    const stop = watchUserPrefs("u3", vi.fn());
    const first = globalThis.__listens[0];
    first.err({ code: "unavailable" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    stop();
    vi.advanceTimersByTime(120_000);
    expect(globalThis.__listens).toHaveLength(1);
    expect(first.unsub).toHaveBeenCalled();
  });
});
