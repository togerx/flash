import { useState } from "react";
import { Check, RotateCcw, Trash2, ShieldCheck, LogOut, Mail, Lock, Sun, Moon, Smartphone } from "lucide-react";
import { Shell, Header, StickyTop, ConfirmModal } from "./ui";
import { useTheme } from "../lib/theme";
import { authErrorMessage, needsPasswordToReauth } from "../lib/auth";
import AppUpdateRow from "./AppUpdateRow";
import { SettingsSection, SettingsRow, SettingsInfo, SettingsSwitch } from "./SettingsList";

/*
 * Page « Compte » (onglet de la navigation), en sections de réglages (voir
 * SettingsList) : profil, connexion, affichage, application, données, zone
 * sensible (suppression du compte).
 * Était une fenêtre (« Mon compte ») avant la barre de navigation.
 *
 * Le compte est anonyme et lié à ce navigateur : le supprimer est définitif,
 * d'où une confirmation qui énumère ce qui va disparaître plutôt qu'un vague
 * « êtes-vous sûr ».
 */
export default function AccountPage({ pseudo, decks, uid, account, onRename, onResetAll, onDelete, onLinkAccount, onSignOut }) {
  const [name, setName] = useState(pseudo);
  const [theme, toggleTheme] = useTheme();
  const [busy, setBusy] = useState(null);          // "reset" | "delete"
  const [confirm, setConfirm] = useState(null);    // "reset" | "delete"
  const [pwd, setPwd] = useState("");              // mot de passe pour confirmer la suppression
  const [err, setErr] = useState("");

  const owned = decks.filter((d) => d.owner === uid).length;
  const joined = decks.length - owned;
  const permanent = account && !account.isAnonymous;
  const needsPwd = needsPasswordToReauth();

  const openConfirm = (kind) => { setErr(""); setPwd(""); setConfirm(kind); };
  const closeConfirm = () => { setConfirm(null); setErr(""); setPwd(""); };

  const saveName = () => {
    const v = name.trim();
    if (v && v !== pseudo) onRename(v);
  };

  /* La fenêtre de confirmation reste ouverte pendant l'opération et affiche
     elle-même sa roue : on ne la ferme qu'une fois l'opération terminée.
     En cas d'échec, on affiche le message dans la fenêtre (mot de passe
     incorrect, reconnexion requise…) plutôt qu'une alerte générique. */
  const run = async (kind, fn) => {
    setErr(""); setBusy(kind);
    try { await fn(); closeConfirm(); }
    catch (e) {
      console.error(e);
      setErr(authErrorMessage(e.code));
      throw e;                       // laisse la confirmation reprendre la main
    } finally { setBusy(null); }
  };

  return (
    <>
      <Shell>
        <StickyTop>
          <Header home inline title="Compte" subtitle={pseudo} />
        </StickyTop>

        {/* Sections par thème, de l'usage courant au plus risqué : profil,
            connexion, affichage, application, données, puis la suppression du
            compte, isolée. En large (≥ 1024 px) : deux colonnes. */}
        <div className="mt-2 grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          <SettingsSection title="Profil">
            <div className="px-4 py-3">
              <label htmlFor="account-pseudo" className="block text-sm font-medium text-slate-800 dark:text-slate-100">Pseudo</label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="account-pseudo"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && saveName()}
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-slate-900 outline-none focus-visible:border-violet-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  onClick={saveName}
                  disabled={!name.trim() || name.trim() === pseudo}
                  className="flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-xl bg-violet-600 px-3.5 font-semibold text-white transition hover:bg-violet-700 disabled:opacity-40"
                >
                  <Check size={16} /> Changer
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">Nom visible par les autres membres de vos paquets.</p>
            </div>
          </SettingsSection>

          <SettingsSection title="Connexion">
            {account?.isAnonymous ? (
              <>
                <SettingsInfo icon={Smartphone} label="Compte local" detail="Lié à cet appareil uniquement" />
                <SettingsRow tone="primary" icon={ShieldCheck} label="Ajouter un e-mail ou Google" detail="Pour retrouver vos paquets sur tous vos appareils" onClick={onLinkAccount} />
              </>
            ) : (
              <>
                <SettingsInfo
                  icon={Mail}
                  label={account?.email || "Compte Google"}
                  trailing={account?.emailVerified
                    ? <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">Vérifié</span>
                    : <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">Non vérifié</span>}
                />
                <SettingsRow icon={LogOut} label="Se déconnecter" onClick={onSignOut} chevron={false} />
              </>
            )}
          </SettingsSection>

          <SettingsSection title="Affichage">
            <SettingsSwitch
              icon={theme === "dark" ? Moon : Sun}
              label="Thème sombre"
              checked={theme === "dark"}
              onChange={toggleTheme}
            />
          </SettingsSection>

          <SettingsSection title="Application">
            <AppUpdateRow />
          </SettingsSection>

          <SettingsSection title="Données">
            <SettingsRow
              icon={RotateCcw}
              label={busy === "reset" ? "Réinitialisation…" : "Réinitialiser mes avancements"}
              detail={`${decks.length} paquet${decks.length > 1 ? "s" : ""} · le suivi des autres membres n'est pas touché`}
              onClick={() => openConfirm("reset")}
              disabled={!!busy || !decks.length}
              busy={busy === "reset"}
              chevron={false}
            />
          </SettingsSection>

          <SettingsSection title="Zone sensible">
            <SettingsRow
              tone="danger"
              icon={Trash2}
              label={busy === "delete" ? "Suppression…" : "Supprimer mon compte"}
              detail={permanent
                ? "Définitif : compte, paquets et progression"
                : "Définitif : compte anonyme lié à cet appareil, irrécupérable"}
              onClick={() => openConfirm("delete")}
              disabled={!!busy}
              busy={busy === "delete"}
              chevron={false}
            />
          </SettingsSection>
        </div>
      </Shell>

      {confirm === "reset" && (
        <ConfirmModal
          title="Réinitialiser tous les avancements ?"
          body={`Vos ${decks.length} paquet${decks.length > 1 ? "s" : ""} repartiront de zéro : toutes les cartes redeviendront « jamais vues ». Le suivi des autres membres n'est pas modifié.`}
          confirmLabel="Tout réinitialiser"
          busyLabel="Réinitialisation…"
          error={err}
          onCancel={closeConfirm}
          onConfirm={() => run("reset", onResetAll)}
        />
      )}

      {confirm === "delete" && (
        <ConfirmModal
          title="Supprimer définitivement votre compte ?"
          body={
            `Cette action est irréversible.\n\n` +
            `• ${owned} paquet${owned > 1 ? "s" : ""} dont vous êtes propriétaire ser${owned > 1 ? "ont" : "a"} supprimé${owned > 1 ? "s" : ""} pour TOUS les membres, avec leurs cartes et leurs images.\n` +
            `• ${joined} paquet${joined > 1 ? "s" : ""} partagé${joined > 1 ? "s" : ""} que vous avez rejoint${joined > 1 ? "s" : ""} continuer${joined > 1 ? "ont" : "a"} d'exister, vous en serez simplement retiré.\n` +
            `• Votre pseudo et votre progression seront effacés.`
          }
          confirmLabel="Supprimer mon compte"
          busyLabel="Suppression du compte…"
          error={err}
          disabled={needsPwd && !pwd}
          onCancel={closeConfirm}
          onConfirm={() => run("delete", () => onDelete(pwd))}
        >
          {needsPwd && (
            <div className="mt-4">
              <p className="mb-1.5 text-sm text-slate-600 dark:text-slate-300">
                Confirmez avec le mot de passe de votre compte :
              </p>
              <div className="relative">
                <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  autoFocus
                  value={pwd}
                  onChange={(e) => setPwd(e.target.value)}
                  placeholder="Mot de passe"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-slate-900 outline-none placeholder:text-slate-400 focus-visible:border-red-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            </div>
          )}
          {permanent && !needsPwd && (
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
              Une fenêtre Google s'ouvrira pour confirmer votre identité.
            </p>
          )}
        </ConfirmModal>
      )}
    </>
  );
}
