import { useRef, useState } from "react";
import { RefreshCw, Info } from "lucide-react";
import { checkForUpdate } from "../lib/appUpdate";
import { SettingsRow, SettingsInfo } from "./SettingsList";

// Libellé affiché après une recherche (idle = rien).
const STATES = {
  idle: "",
  checking: "Recherche…",
  "up-to-date": "À jour",
  available: "Disponible",
  offline: "Hors connexion",
  unavailable: "Indisponible",
  failed: "Échec",
};

/* Lignes « Application » de la page Compte : chercher une nouvelle version (si
   elle existe, le bandeau UpdatePrompt propose de l'installer) et la date du
   build, pour savoir quelle version tourne sur un appareil. À placer dans une
   SettingsSection. */
export default function AppUpdateRow() {
  const [state, setState] = useState("idle");
  const running = useRef(false);

  const check = async () => {
    if (running.current) return;
    running.current = true;
    setState("checking");
    setState(await checkForUpdate(Date.now()));
    running.current = false;
  };

  const stateCls = state === "available" ? "font-semibold text-violet-700 dark:text-violet-300"
    : state === "failed" ? "text-red-600 dark:text-red-400"
    : "text-slate-500 dark:text-slate-400";

  return (
    <>
      <SettingsRow
        icon={RefreshCw}
        label="Rechercher une mise à jour"
        onClick={check}
        disabled={state === "checking"}
        busy={state === "checking"}
        trailing={STATES[state] ? <span className={`shrink-0 text-sm ${stateCls}`}>{STATES[state]}</span> : undefined}
      />
      {/* Résultat annoncé aux lecteurs d'écran. */}
      <span role="status" className="sr-only">{STATES[state]}</span>
      <SettingsInfo icon={Info} label="Version" trailing={<span className="shrink-0 text-sm text-slate-500 dark:text-slate-400">{__APP_BUILD__}</span>} />
    </>
  );
}
