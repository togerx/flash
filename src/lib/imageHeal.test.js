import { describe, expect, it } from "vitest";
import { isRetried, isStorageImage, originalUrl, retryUrl } from "./imageHeal";

const URL_IMG = "https://firebasestorage.googleapis.com/v0/b/x.firebasestorage.app/o/deck-images%2Fshared%2Fab.jpg?alt=media&token=t1";

describe("réparation des images", () => {
  it("ne vise que les images Firebase Storage", () => {
    expect(isStorageImage(URL_IMG)).toBe(true);
    expect(isStorageImage("/logo.png")).toBe(false);
    expect(isStorageImage("data:image/png;base64,AAA")).toBe(false);
    expect(isStorageImage(undefined)).toBe(false);
  });

  it("l'URL de relance garde l'image et son jeton, et se reconnaît", () => {
    const r = retryUrl(URL_IMG);
    expect(r).toContain("alt=media");
    expect(r).toContain("token=t1");
    expect(r).toContain("deck-images%2Fshared%2Fab.jpg");
    expect(isRetried(r)).toBe(true);
    expect(isRetried(URL_IMG)).toBe(false);
  });

  it("une seule relance : relancer une URL déjà relancée ne change rien", () => {
    expect(retryUrl(retryUrl(URL_IMG))).toBe(retryUrl(URL_IMG));
  });

  it("retrouve l'URL d'origine (clé du cache)", () => {
    expect(originalUrl(retryUrl(URL_IMG))).toBe(new URL(URL_IMG).toString());
  });

  it("tolère une adresse invalide", () => {
    expect(isRetried("pas une url")).toBe(false);
  });
});
