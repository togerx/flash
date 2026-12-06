# Flash — mémoire projet (pour Claude Code)

Application web de **flashcards collaboratives** (texte + image) destinée à un
**groupe de travail**. Réviser à plusieurs à partir de paquets de cartes
recto/verso, partagés par code ou via des groupes-catalogues. Priorité forte :
**rester gratuit et sans serveur** (pas de Cloud Functions). Réponds et commente
**en français**.

---

## Stack

- **React 18 + Vite 5**, **Tailwind CSS 3** (classes utilitaires de base ;
  `darkMode: "class"`)
- **Firebase 10** : Firestore (données), Storage (images), Auth
  (anonyme + e-mail/mot de passe + Google), Hosting
- **PWA** : `vite-plugin-pwa` (service worker, installable, mode hors ligne)
- **browser-image-compression** (compression images), **lucide-react** (icônes)
- **fflate** (dézip .apkg), **fzstd** (zstd des .apkg récents),
  **sql.js** (lecture SQLite des .apkg) — tous chargés à la demande
- **firebase-admin** (devDependency, script d'administration uniquement)
- **Vitest** (devDependency) : tests de la logique pure (`src/**/*.test.js`,
  config `vitest.config.js`, sans parallélisme de fichiers)

## Environnement de dev

- OS **Windows 10**, terminal **PowerShell** (⚠️ pas cmd.exe)
- Chemin : `C:\Users\tioct\flash` · Node v25
- Le serveur de dev tape sur le **vrai** projet Firebase (pas d'émulateur)
- Projet Firebase **flash-25f97**, plan **Blaze** (obligatoire pour Storage : en Spark, les
  images ne s'affichent plus), région Europe

## ⚠️ État de déploiement (à faire / à configurer)

Beaucoup a été ajouté qui **n'est pas encore en ligne**. Avant que groupes, accès
publié et comptes ne fonctionnent :

1. **Activer les fournisseurs d'auth** dans la console Firebase → Authentication →
   Sign-in method : **E-mail/mot de passe** et **Google** (l'anonyme est déjà
   activé). Sans ça : `auth/operation-not-allowed`.
2. `npm run deploy:rules` — publie règles Firestore + **index composite `groups`**
   (attendre qu'il passe « Activé », 1-2 min) + règles Storage.
3. `npm run deploy` — build + mise en ligne du site.

**Non testé en conditions réelles** (nécessite les points ci-dessus) : inscription
e-mail, connexion Google, vérification e-mail, réinitialisation mot de passe, et
surtout la **migration de données** (compte anonyme → compte permanent). Tester la
migration avec un compte jetable AVANT de généraliser (priorité : ne pas perdre de
données).

## Modèle de données (Firestore)

```
decks/{deckId}
  name, owner (uid), ownerPseudo, members: [uid...], pseudos: {uid: pseudo},
  code, createdAt, cardCount, membersCanEdit (bool, défaut false),
  stats: {uid: {apprise, arevoir}},   # compteurs dénormalisés, par utilisateur
  groups: [groupId...]                 # groupes où le paquet est publié
  cards/{cardId}
    rectoText, versoText,
    rectoImgUrl, rectoImgPath, versoImgUrl, versoImgPath,
    order (tri), createdAt,
    learned: {uid: bool},              # true apprise, false à revoir, absent jamais vue
    srs: {uid: {etat, I, EF, due, step}}   # répétition espacée, par utilisateur

shareCodes/{CODE}        # code -> deckId (rejoindre un paquet)
  deckId, name

groups/{groupId}         # groupe = catalogue de paquets
  name, owner, ownerPseudo, members: [uid...], pseudos: {uid: pseudo},
  code, deckCount, lastPublishedAt, createdAt
  folders/{folderId}     # dossier du groupe : name, createdBy, createdAt
                         # (un doc par dossier : les règles vérifient le créateur)
  catalog/{deckId}       # entrée de vitrine (métadonnées, sans les cartes)
    deckId, name, ownerUid, ownerPseudo, cardCount, addedAt,
    folderId             # dossier du groupe, rangé par l'AUTEUR du paquet ; absent
                         # ou dossier supprimé = « sans dossier » (lib/groupFolders.js)

groupCodes/{CODE}        # code -> groupId (rejoindre un groupe)
  groupId, name

users/{uid}              # préférences PRIVÉES de l'utilisateur (jamais partagées)
  folders: [{id, name}]              # dossiers perso (étiquettes) de l'accueil
  deckTags: {deckId: [folderId...]}  # étiquettes d'un paquet, pour CET utilisateur
```

- **Compteurs dénormalisés** (`cardCount`, `stats`) : évitent de lire toutes les
  cartes pour afficher la progression sur l'accueil (le doc paquet est déjà lu par
  `watchDecks`). Maintenus atomiquement à chaque écriture (writeBatch + `increment`),
  et **auto-réparés** à l'ouverture d'un paquet (`repairDeckStats`, jamais depuis le
  cache, uniquement la clé de l'utilisateur courant).

## Images (Storage) — adressées par contenu

- Chemin : `deck-images/shared/{sha256-du-contenu-compressé}.jpg`
- **Partagées** : deux images identiques = un seul fichier. Copier/exporter/fusionner
  un paquet **ne duplique rien** (réutilise le chemin). C'est aussi ce qui a rendu
  **CORS inutile** (plus de `fetch` du contenu ; les `<img>` n'y sont pas soumises).
- **Jamais supprimées automatiquement** (`deleteImageByPath` ignore `shared/`) :
  un fichier peut être référencé ailleurs. L'espace se récupère hors ligne avec
  `npm run purge:images` (script admin, nécessite `serviceAccount.json`).
- Plafond **50 Ko/image** (constantes dans `src/lib/image.js`).

## Authentification (`src/lib/auth.js`)

- Trois modes : **anonyme** (historique, session locale), **e-mail/mot de passe**
  (vérifié par LIEN Firebase), **Google**.
- **Liaison** (`link…`) : transforme un compte anonyme en permanent **sans changer
  l'uid** → données préservées, zéro migration. Chemin sûr par défaut.
- Si l'identifiant appartient déjà à un compte (autre appareil) : Firebase renvoie
  `…-already-in-use` → on se connecte, et l'app **fusionne en UNION** les données
  de CET APPAREIL vers le compte (`snapshotForMigration` avant, puis
  `applyMigration` après connexion) : paquets possédés recréés, et pour les
  paquets rejoints **communs** (mêmes docs partagés) l'avancement est **réuni sans
  rétrograder** (`unionProgress` dans `srs.js` : connu ∪ quoi que ce soit = connu).
  But : consolider plusieurs comptes en un sans rien perdre. Aucune réattribution,
  aucune donnée d'autrui touchée.
  - **Filet anti-perte** : le snapshot est persisté en localStorage
    (`flash.pendingMigration`) AVANT toute étape destructive ; `applyMigration`
    retire chaque paquet traité du registre, et une fusion interrompue est
    **reprise au prochain chargement** (effet dédié dans `App.jsx`).
  - **Limite connue** : un paquet **possédé** par le compte source ET déjà utilisé
    par le compte cible (cas rare : owner = source, membre = cible sur le même doc)
    est recréé à partir de la seule progression de la source ; l'avancement propre
    de la cible sur ce doc n'est pas réuni (les paquets communs visés sont les
    paquets **rejoints** de part et d'autre).
- Vérification e-mail = **lien** (natif Firebase), pas un code (un code exigerait un
  backend). Réinitialisation mot de passe = lien Firebase.
- **« Rester connecté »** (écran de connexion, coché par défaut) : coché = session gardée
  sur l'appareil (IndexedDB, défaut Firebase) ; décoché = session d'onglet, fermée avec
  le navigateur. Appliqué à l'affichage et au changement de la case, JAMAIS juste avant
  `signInWithPopup` (Safari bloquerait la fenêtre Google). Une session **anonyme** est
  toujours gardée sur l'appareil (la perdre = perdre ses paquets).
- Connexion par **e-mail uniquement** (Firebase ne connecte pas au pseudo). Le pseudo
  reste un nom d'affichage non unique ; pour un compte permanent il vient de
  `displayName` (fait autorité, mis à jour au renommage).

## Règles de sécurité (résumé — voir `firestore.rules`)

- **Paquets** : lecture réservée aux membres, **ou** — si le paquet est publié dans
  un groupe (`groups`) — aux **membres de ce groupe** (aperçu sans rejoindre). Ce
  n'est plus « tous les connectés » : la règle lit l'appartenance dans les docs de
  groupe (`readableViaGroup`, teste les 4 premiers groupes du paquet, `exists`-safe
  contre un groupe supprimé mais encore listé). Écriture réservée aux membres.
- Édition du contenu : propriétaire, ou membres si `membersCanEdit`. Suivi
  (`learned` + `srs`) : tout membre, mais **seulement sa propre clé** `uid`.
- **Personne ne retire un autre membre** (`othersUnchanged`) ; on rejoint/quitte
  seulement soi-même. `pseudos` : chacun n'écrit que sa clé.
- Publier/dépublier un paquet : le propriétaire ajuste `deck.groups` + écrit
  l'entrée `catalog` (membre du groupe requis).
- `shareCodes`/`groupCodes` : suppression permise seulement si la cible n'existe
  plus (nettoyage sans « dé-partager » un vivant).
- `users/{uid}` : **strictement privé** — chacun ne lit et n'écrit que son propre
  document (dossiers perso). Rien d'autrui n'y est visible.
- **Dossiers de groupe** (`groups/{id}/folders`) : création par tout membre
  (`createdBy` = soi, nom 1-60 car.) ; renommer/supprimer par le créateur ou le
  propriétaire du groupe ; `createdBy` immuable. Entrée de catalogue : mise à jour réservée à son auteur DÉJÀ
  enregistré (`resource.data.ownerUid`), `folderId` texte court ou absent.
- Storage : images < 100 Ko, type `image/*`.

## Structure des fichiers

```
src/
  firebase.js            init Firebase + cache Firestore persistant (hors ligne)
  lib/
    auth.js              comptes : anonyme/e-mail/google, liaison, vérif, reset
    decks.js             CRUD paquets/cartes, compteurs, copie, fusion, migration
    srs.js               répétition espacée (SM-2) — calcul pur, testable seul
    groups.js            groupes-catalogues + notifications (marqueur local)
    folders.js           dossiers perso (étiquettes) : doc users/{uid}, sync + hors ligne
    image.js             compression + upload adressé par contenu (sha256)
    import.js            parseur texte Anki/Quizlet + HTML→texte balisé
    anki.js              lecture .apkg (ZIP + SQLite, formats legacy et v3 zstd)
    listInput.js         continuation de listes à la saisie (Entrée)
    offline.js           paquets « disponibles hors ligne » (préchargement)
    online.js            hook état réseau (useOnline)
    theme.js             thème clair/sombre (useTheme)
    deckMeta.js          dates locales (ajout, dernière révision) pour le tri
  components/
    ui.jsx               primitives : Shell, Header, Modal (pile Échap/Entrée),
                         ConfirmModal, Logo/HomeLogo, Loading, Highlight, useEscapeClose,
                         useEnterAction
    AuthScreen.jsx       écran non connecté (login/signup/google/reset/anonyme)
    LinkAccountModal.jsx rattacher un compte à une session anonyme
    NavLayout.jsx        navigation principale : onglets Paquets · Groupes · Compte
                         (barre du bas < 768 px, barre latérale ≥ 768 px)
    AccountPage.jsx      page Compte en sections : Profil · Connexion · Affichage ·
                         Application · Données · Zone sensible (ex-fenêtre « Mon compte »)
    SettingsList.jsx     briques de réglages : section titrée, ligne d'action, ligne
                         d'info, interrupteur (toutes alignées à gauche, 52 px min.)
    AppUpdateRow.jsx     « Rechercher une mise à jour » + date du build
    UpdatePrompt.jsx     bandeau « nouvelle version disponible »
    DeckView.jsx         cartes d'un paquet : éditeur, recherche, sélection,
                         partage, publication en groupe, révision libre/guidée
    Review.jsx           révision libre (série paramétrée, clavier, animations)
    GuidedReview.jsx     révision guidée (répétition espacée)
    MultiReview.jsx      révision libre sur plusieurs paquets
    CropModal.jsx        recadrage image (overlay propre)
    TableModal.jsx       éditeur de tableau (grille)
    RichText.jsx         rendu tableaux / listes à puces / numérotées
    DeckProgress.jsx     barre apprises/à revoir/non vues (survol chiffré)
    ImportModal.jsx      import .apkg/.txt/.csv (fichier ou glisser-déposer)
    GroupView.jsx        vitrine d'un groupe (voir / rejoindre les paquets)
    GroupsPage.jsx       page Groupes : liste/création/jonction (ex-fenêtre)
    FoldersModal.jsx     dossiers perso : FoldersModal (gérer) + FolderPicker (assigner)
  App.jsx                auth, routage des vues, accueil (tri, recherche, groupes,
                         sélection multiple, fusion, révision multi-paquets)
scripts/purge-images.mjs script admin (firebase-admin) : purge images orphelines
firestore.rules · storage.rules · firestore.indexes.json · firebase.json
cors.json                (optionnel — CORS Storage, désormais peu utile)
```

## Fonctionnalités implémentées

**Paquets & cartes**
- Créer / renommer / supprimer / copier / **fusionner** des paquets (temps réel)
- Rejoindre par code ; quitter ; droit d'édition réglable par le propriétaire
- Cartes recto/verso texte + image (recadrage pan/zoom + compression < 50 Ko)
- **Réordonner** par glisser-déposer (champ `order`)
- **Tri d'affichage** des cartes (ordre du paquet / date de création / question /
  réponse, croissant ou décroissant) : **personnel**, ne change pas l'ordre du
  paquet pour les autres ; mémorisé sur l'appareil (`lib/cardSort.js`). Le
  glisser-déposer n'est actif qu'en « ordre du paquet » croissant
- **Tri derrière UN bouton icône** (`SortMenu.jsx`, accueil ET vue paquet, à côté de
  la recherche) : menu « Trier par » puis « Ordre », coche sur le choix courant ;
  choisir referme ; ferme aussi au clic à côté et à Échap (pile `useEscapeClose` :
  le glissé entre onglets est suspendu pendant qu'il est ouvert) ; ↑ ↓ au clavier
- **Sélection de cartes par appui long** (plus de bouton « Sélectionner ») : coche
  la carte ; ensuite chaque toucher coche/décoche (calque : ni édition ni suivi par
  erreur) ; sortie par ✕, Échap ou en décochant la dernière
- **Recherche** dans les cartes d'un paquet ; **sélection** de cartes (supprimer,
  exporter comme nouveau paquet) ; réinitialiser sa progression
- Éditeur riche : barre d'outils **listes à puces / numérotées / tableau**,
  continuation de liste à la saisie, aperçu ; rendu tableaux/listes en révision
- Import **Anki (.apkg** legacy + v3 zstd**) / Quizlet / texte** (fichier ou
  glisser-déposer ; pas d'attribut `accept` pour compatibilité iPad)

**Révision**
- **Libre** : série paramétrée (sens, ordre normal/inverse/aléatoire, plage, filtre
  jamais vues/à revoir/apprises, nombre) ; auto-éval ✓/✗ ; barre d'avancement ;
  animation de contour ; agrandissement image ; **clavier** (espace retourne,
  ← → naviguent, ↑ je sais / ↓ à revoir) ; écran de fin (recommencer / nouvelle
  série / terminer) + bilan
- **Guidée** (répétition espacée SM-2, `srs.js`) : file composée par échéance,
  paliers d'acquisition (1 min / 10 min) puis maintien (notes 1-4), animation
  « Encore » à chaque carte revue, répartition en direct. **Unifiée** avec la libre :
  auto-éval libre et notes guidées écrivent le même historique (`setCardProgress`)
- **Multi-paquets** : réviser librement plusieurs paquets à la fois (chaque carte
  garde son `deckId` pour écrire au bon endroit)
- Suivi d'apprentissage par utilisateur : 3 états (jamais vue / apprise / à revoir),
  barre de progression sur la vue paquet et sur l'accueil (compteurs dénormalisés)

**Accueil**
- **Tri** (date d'ajout / dernière révision / nom / créateur) avec sens
  croissant/décroissant ; **recherche** paquet + créateur avec **surlignage** du
  texte trouvé (insensible aux accents)
- Menu **« ⋮ »** par vignette (hors ligne, copier, **dossiers**, renommer, supprimer/quitter)
- Raccourci « Réviser » (séance guidée recommandée)
- **Affichage liste / grille compacte** (`ViewToggle.jsx` + `lib/deckView.js`), sur
  l'accueil (à côté du tri) ET la vitrine d'un groupe (barre d'outils) ; préférence
  de l'appareil COMMUNE aux deux listes. Liste = une vignette complète par ligne
  (défaut). Grille = 2 vignettes par ligne (3 dès 640 px) : nom, cartes,
  progression ; toucher = ouvrir (accueil) / Voir (groupe) ; ⋮ (accueil) ou
  « + » Rejoindre (groupe) en coin. Pas de poignée de rangement, de raccourci
  « Réviser » ni de « Classer » en grille (passer en liste, ou ⋮ / sélection).
- **Sélection par appui long** sur une vignette (plus de bouton « Sélectionner ») :
  coche ce paquet ; ensuite chaque toucher coche/décoche (calque par-dessus la
  vignette : rien ne s'ouvre). Barre d'actions (Réviser, Fusionner, Ranger, tout
  cocher) **dans l'en-tête collant** ; on sort par ✕, Échap, ou en décochant le
  dernier. Appui long : `lib/longPress.js` (450 ms, 8 px de tolérance ; avale le
  clic suivant et le menu contextuel ; ignore `[data-no-longpress]` et les champs).
- **Dossiers** (étiquettes) **personnels** : rangent SA liste d'accueil (barre de
  filtres Tous/dossier/Sans dossier), un paquet peut porter plusieurs étiquettes.
  Assignation par carte (⋮ « Dossiers… ») ou en lot (sélection → « Ranger »).
  Barre de dossiers sur **UNE ligne défilant latéralement, sans barre de défilement**
  (classe `.no-scrollbar`), qui déborde jusqu'aux bords de l'écran ; le dossier
  sélectionné (élargi par ses icônes) revient dans le champ, à 16 px du bord
  (`scroll-padding`).
  **Gérés sur place** dans la barre de puces (plus de bouton/fenêtre « Dossiers ») :
  **+** en fin de liste crée un dossier ; le dossier **sélectionné** porte ses icônes
  **renommer** (saisie sur place) et **supprimer** (confirmation) ; **appui long** sur
  une puce puis glisser = la **déplacer** (ordre affiché en direct, enregistré au
  relâchement ; `moveId` dans `lib/listOrder.js`, testé). La barre a
  `data-no-tab-swipe` et un écouteur `touchmove` NON passif posé d'avance (sinon le
  navigateur défile et coupe le glisser).
  Stockés dans `users/{uid}` → **synchronisés** entre appareils, gérés hors ligne
  par le cache. **Écoute robuste** (`watchUserPrefs`) : une écoute Firestore en
  erreur s'arrête pour de bon → on garde les derniers dossiers affichés et on relance
  après 2 s, 4 s, 8 s… (≤ 1 min) ; un refus des règles est signalé en clair dans la
  console. Dernières valeurs mémorisées (`cachedUserPrefs`) : pas de barre vide au
  retour sur l'onglet. Distincts des **groupes** (qui, eux, sont partagés). L'uid étant
  préservé à la liaison d'un compte anonyme, ils suivent tout seuls ; seule la
  migration par copie devrait les réunir (à faire — voir « Reste à faire »).

**Groupes (catalogues)** — voir « État de déploiement »
- Créer / rejoindre par code ; vitrine des paquets publiés ; **Voir** (aperçu sans
  rejoindre, grâce à `deck.groups` + règle de lecture) / **Rejoindre**
- **Dossiers du groupe** (décision utilisateur) : **tout membre** en crée ; seuls
  leur **créateur** et le **propriétaire du groupe** les renomment/suppriment ;
  chacun range **ses propres** paquets publiés (`catalog.folderId`, un seul dossier
  par paquet). Ordre alphabétique (pas de réordonnancement : il faudrait écrire les
  dossiers d'autrui). Filtre par puces dans la vitrine.
- Publier ses paquets depuis la modale de partage ; **notifications** « Nouveau »
  (comparaison `lastPublishedAt` à un marqueur `localStorage`, par appareil)

**Comptes** — voir « État de déploiement »
- Écran login/signup, Google, e-mail/mot de passe, mot de passe oublié, anonyme
- Liaison anonyme → permanent (uid préservé) ; migration par copie sinon
- Bannières « sécuriser le compte » (anonyme) et « vérifier l'e-mail »

**Transverse**
- **Navigation** (`NavLayout`, décisions utilisateur) : 3 onglets **Paquets · Groupes ·
  Compte**. **Barre latérale** (224 px) si l'écran fait ≥ 768 px de large **ET**
  ≥ 500 px de haut (variante Tailwind `nav:`, même seuil dans index.css) ; sinon
  **barre d'onglets en bas** — un téléphone tourné à l'horizontale (large mais bas)
  garde donc la barre du bas et toute sa largeur.
  Visible partout (aussi dans un paquet ou un groupe) **sauf pendant une révision**
  (signal `enterReview()`). Changer d'onglet ramène à sa racine. Un paquet ouvert
  depuis un groupe garde la vitrine « dessous » : « retour » y ramène. Le contenu
  reste au même endroit de l'arbre React (seules les classes changent) : démonter la
  vue paquet au début d'une révision perdrait son état. `html.has-app-nav` +
  variables `--nav-bottom` / `--nav-left` (index.css) : hauteur des pages
  (`.min-h-page`) et position du bandeau de mise à jour.
- **Écran horizontal = toute la largeur** (décision utilisateur) : `Shell` n'est plafonné
  à 768 px qu'en vertical (`landscape:max-w-none`). Les grilles compactes gagnent des
  colonnes sur grand écran (4 dès 1024 px, 5 dès 1280, 6 dès 1536) ; les cartes de
  révision gardent leur propre largeur max (`max-w-md`).
- **Gestes entre onglets** (repris de **Darts Scorer**, `lib/tabSwipe.js` pur et testé
  + `lib/useTabSwipe.js`) : **glissé long** gauche/droite (30 % de la largeur, ou
  lancé franc ≥ 15 %) ; la page suit le doigt, une **pastille** annonce l'onglet visé
  et se remplit au seuil (vibration légère), résistance au bout de la barre ; la
  **barrette** de la barre du bas suit le doigt (`--tab-drag`) ; l'icône active se
  soulève ; au tap, l'onglet arrive du côté de son icône. Événements **tactiles**
  passifs (pas pointeurs), contenu en `touch-action: pan-y pinch-zoom`. **Désactivé**
  si une fenêtre ou une sous-page est ouverte (`hasOpenLayer()` dans ui.jsx), depuis le
  bord gauche (24 px), dans les champs et `[data-no-tab-swipe]`. ⚠️ La coquille porte
  un groupe Tailwind **nommé** (`group/nav`) : un simple `group` faisait apparaître
  toutes les infobulles `group-hover` des descendants au survol de la page.
- **Page Paquets sans barre de défilement** (classe `no-scrollbar` sur `<html>`, comme
  l'accueil de Darts Scorer). En-têtes collants : **pas de filet**, une ombre douce
  seulement quand la liste passe dessous.
- **Page Compte** : sections de réglages façon iOS/Android (`SettingsList`), ordonnées de
  l'usage courant au plus risqué ; toutes les lignes alignées à gauche (icône, libellé,
  précision, valeur/chevron), seul « Changer » (bouton de formulaire) est centré. Deux
  colonnes dès 1024 px. ⚠️ grille en `grid-cols-1` explicite : sans, la colonne prend la
  largeur du contenu et déborde.
- **Thème sombre** (interrupteur « Thème sombre » dans l'onglet Compte ; script anti-flash dans `index.html`)
- **Mises à jour** (repris de Pilot Maths Trainer) : `registerType: "prompt"` — une
  nouvelle version s'installe EN ATTENTE et le bandeau `UpdatePrompt` (monté dans
  `main.jsx`) propose « Mettre à jour » ; jamais affiché pendant une révision
  (`enterReview()` dans Review/GuidedReview/MultiReview). Vérif. au retour dans l'app
  (≤ 1 fois / 15 min) et bouton « Rechercher une mise à jour » + date du build
  (`__APP_BUILD__`) dans « Mon compte » (`AppUpdateRow`). Logique : `lib/appUpdate.js`
  (testée). Le bandeau n'existe pas en `npm run dev` (pas de service worker) : tester
  avec `npm run build` puis la config de prévisualisation `flash-preview` (port 4173).
- **Hors ligne** : PWA installable, cache Firestore persistant, paquets « disponibles
  hors ligne » (préchargement cartes + images), blocage clair des actions image
  (Storage n'a pas de file d'attente)
- **Clavier** : Échap ferme la modale du dessus (pile) et les barres de création ;
  **Entrée = bouton principal** de la modale (`data-primary`, ignoré dans les champs)
- **En-têtes des 3 onglets « en ligne »** (`Header inline`) : logo, titre et sous-titre
  (`X paquets`, `X groupes`, pseudo) sur UNE ligne, titre et sous-titre sur la même
  ligne de base ; le titre ne se tronque pas, le sous-titre cède s'il manque de place.
  Titre de l'accueil : « Paquets » (nom de l'onglet). ⚠️ `logo.png` a **32 % de marge
  transparente de chaque côté** : `Logo trim` la retire (marges négatives) pour coller
  le dessin à la marge de page, à 10 px du titre.
- **Téléphone (< 768 px) : actions en icônes** dans l'en-tête des pages Paquets
  (Nouveau / Rejoindre / Importer) et Groupes (Créer / Rejoindre), en UN bloc compact
  (`HeaderActions`, boutons accolés 40 × 44 px, le premier en violet) — ainsi
  « 6 paquets » tient jusqu'à 360 px. À partir de 768 px : boutons avec texte dessous.
- **En-tête collant** (`StickyTop` dans `ui.jsx`) sur l'accueil, la vue paquet et la
  vitrine d'un groupe : titre + barre d'outils restent en haut, la liste défile derrière
- Logo (`assets/icon.png`) partout : accueil, en-têtes (bouton retour accueil),
  favicon, icônes PWA ; animation de respiration pour les chargements

## Clés localStorage

`flash.pseudo` · `flash.theme` · `flash.offlineDecks` · `flash.deckMeta`
(dates ajout/révision) · `flash.groupSeen` (notifications groupes) ·
`flash.cardSort` (tri d'affichage des cartes) · `flash.rememberMe` (case « Rester connecté ») ·
`flash.deckView` (listes de paquets : `list` | `grid`)

## Commandes

```powershell
npm run dev            # serveur de dev Vite
npm run build          # build de production (dist/)
npm test               # tests Vitest (logique pure)
npm run deploy         # build + firebase deploy (site en ligne)
npm run deploy:rules   # règles + index + storage (À FAIRE pour groupes/auth)
npm run purge:images   # admin : purge images orphelines (serviceAccount.json requis)
firebase login
```

## Pièges déjà rencontrés (ne pas refaire)

- ⚠️ **Encodage Windows** : ne PAS éditer via
  `(Get-Content f) -replace ... | Set-Content -Encoding utf8` (ajoute un BOM, casse
  `package.json`, double-encode les accents). Utiliser les outils d'édition, ou
  `[System.IO.File]::WriteAllText(path, texte, (New-Object System.Text.UTF8Encoding($false)))`.
- **Vite ne lit `.env` qu'au démarrage** : après modif, couper (Ctrl+C) et relancer.
- **Déployer règles + index AVANT de tester** (le dev server utilise le vrai Firestore).
  `failed-precondition ... index building` = attendre que l'index passe « Activé ».
- Erreurs `auth/*` = console Firebase (fournisseur non activé, domaines autorisés),
  pas `.env`. `auth/operation-not-allowed` = fournisseur pas activé.
- **`min-h-0` sur les enfants flex** : sans lui, un enfant flex ne rétrécit pas sous
  son contenu (cartes de révision qui débordent, pieds de modale poussés hors écran).
- **Barre d'onglets du bas qui disparaissait un instant** en changeant de page : (1) un
  écran rendu HORS de `NavLayout` (l'attente « Ouverture du paquet… ») démontait la
  barre — tout écran connecté doit passer par `screen` dans App ; (2) Safari iOS fait
  clignoter un élément fixe **flouté** (`backdrop-blur`) quand la page animée derrière
  change : la barre est **opaque** et sur sa propre couche (`translateZ(0)`).
- **Images invisibles après une panne de Storage** : Storage exige l'offre **Blaze** (projet
  repassé en Spark = images bloquées). Pire, le service worker garde les images en
  « cache d'abord » 60 jours et une `<img>` reçoit des réponses OPAQUES : les erreurs
  servies pendant la panne ont été mises en cache et resservies après le retour en
  Blaze. Parade (`lib/imageHeal.js`, testé) : cache renommé `images-cartes-v2` (même nom
  dans vite.config.js) + ancien supprimé au démarrage ; une image Storage en erreur est
  retirée du cache et relancée UNE fois (paramètre `_retry`, ignoré par Storage).
- **`StrictMode`** double-monte les effets en dev : ne pas s'appuyer sur un `setTimeout`
  nettoyé par un autre effet (le badge « Encore » a été cassé ainsi).
- **Compteurs dénormalisés** : toute mutation de carte doit ajuster `stats`/`cardCount`
  dans le MÊME writeBatch ; `repairDeckStats` rattrape, mais jamais depuis le cache.
- Un fichier ouvert non sauvegardé dans l'éditeur peut **écraser** mes modifications
  lors d'une sauvegarde (un bouton avait disparu ainsi).

## Reste à faire / pistes

- **Déployer** règles+index et **activer les fournisseurs d'auth** (voir plus haut).
  ⚠️ Les **dossiers perso** (`users/{uid}`) exigent `npm run deploy:rules` : sans
  la règle déployée, les écritures sont refusées (permission-denied) et rien ne
  persiste (l'UI apparaît mais le rangement ne « prend » pas).
- **Fusion de comptes → dossiers** : le cas *liaison* préserve l'uid (dossiers
  gardés d'office). Le cas *migration par copie* (uid différent) devrait réunir
  `folders` + `deckTags` dans `applyMigration` ; **limite** : les paquets possédés
  recréés reçoivent de nouveaux id, donc leurs étiquettes ne suivraient pas sans
  remappage. Non implémenté pour l'instant.
- Tester migration, inscription, Google, vérification, reset (nécessite le déploiement)
- (option) CI GitHub Actions : secrets `VITE_*`, compte de service, `projectId`
- (option) Code-splitting du bundle (~968 Ko) : `import()` dynamique de Firebase
- (hors périmètre) Statistiques de réussite avancées
