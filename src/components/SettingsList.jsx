import { ChevronRight, Loader2 } from "lucide-react";

/*
 * Briques d'une page de réglages (page Compte), à la manière des réglages iOS /
 * Android : des SECTIONS titrées, faites de LIGNES homogènes — icône à gauche,
 * libellé (+ précision en dessous), valeur ou chevron à droite. Toutes les
 * lignes sont alignées à gauche, même hauteur minimale (52 px, au pouce).
 */

export function SettingsSection({ title, children }) {
  return (
    <section>
      <h2 className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{title}</h2>
      <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 dark:divide-slate-800 dark:bg-slate-900 dark:ring-slate-700">
        {children}
      </div>
    </section>
  );
}

const TONES = {
  default: { text: "text-slate-800 dark:text-slate-100", icon: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" },
  primary: { text: "text-violet-700 dark:text-violet-300", icon: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300" },
  danger: { text: "text-red-700 dark:text-red-400", icon: "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400" },
};

/* Contenu commun d'une ligne : pastille d'icône, libellé, précision, fin de ligne. */
function RowBody({ icon: Icon, label, detail, trailing, tone = "default", busy }) {
  const t = TONES[tone];
  return (
    <>
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${t.icon}`} aria-hidden="true">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Icon size={16} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block font-medium ${t.text}`}>{label}</span>
        {detail && <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{detail}</span>}
      </span>
      {trailing}
    </>
  );
}

const rowCls = "flex min-h-[52px] w-full items-center gap-3 px-4 py-2.5 text-left";

/* Ligne d'action (bouton). Par défaut un chevron indique qu'on va plus loin. */
export function SettingsRow({ onClick, disabled, trailing, chevron = true, ...body }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${rowCls} transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-slate-800/60`}
    >
      <RowBody
        {...body}
        trailing={trailing ?? (chevron && <ChevronRight size={18} className="shrink-0 text-slate-300 dark:text-slate-600" aria-hidden="true" />)}
      />
    </button>
  );
}

/* Ligne d'information (non cliquable). */
export function SettingsInfo({ trailing, ...body }) {
  return <div className={rowCls}><RowBody {...body} trailing={trailing} /></div>;
}

/* Interrupteur (rôle switch) : toute la ligne le bascule. */
export function SettingsSwitch({ checked, onChange, ...body }) {
  return (
    <button role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={`${rowCls} transition hover:bg-slate-50 dark:hover:bg-slate-800/60`}>
      <RowBody
        {...body}
        trailing={
          <span className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${checked ? "bg-violet-600" : "bg-slate-300 dark:bg-slate-600"}`} aria-hidden="true">
            <span className={`h-5 w-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`} />
          </span>
        }
      />
    </button>
  );
}
