/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  // Le thème est piloté par une classe sur <html> (voir src/lib/theme.js) plutôt
  // que par la préférence système seule : le choix de l'utilisateur prime.
  darkMode: "class",
  theme: {
    extend: {
      screens: {
        // Barre de navigation LATÉRALE : écran assez large ET assez haut. Un
        // téléphone tourné à l'horizontale (large mais bas) garde la barre du bas
        // et toute sa largeur (décision utilisateur : bascule selon la largeur,
        // téléphone tourné compris dans « téléphone »). Même seuil dans index.css.
        nav: { raw: "(min-width: 768px) and (min-height: 500px)" },
      },
    },
  },
  plugins: [],
};
