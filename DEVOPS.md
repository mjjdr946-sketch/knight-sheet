# Devops — Knight Sheet (itération 10)

## Variables d'environnement

| Variable | Rôle | Défaut |
|---|---|---|
| `SHEET_PASSWORD` | Sas d'entrée (login) + dérive le secret HMAC des sessions | — (obligatoire en prod) |
| `KNIGHT_DB_PATH` | Chemin du fichier SQLite | `/data/knight.db` (volume Docker) |

## Base de données

- SQLite (`better-sqlite3`), fichier unique + WAL. **Monté en volume Docker** :
  `docker run -v knight-data:/data ...` (ou bind mount).
- Schéma versionné : table `schema_version` (v1). Migration = incrémenter
  `migrer()` dans `src/lib/db.ts`.
- Tables : `accounts` (seed automatique des 4 comptes au premier lancement :
  nuncyco=`mj`, bigboy/xcypher/albatar=`joueur`), `chevaliers` (JSON de fiche
  versionné + accountId), `adversaires`, `sessions_combat` (par compte).

## Sauvegarde / restauration

```bash
# sauvegarde
docker exec knight-app cp /data/knight.db /data/knight.db.bak
# ou à froid (recette) : copier le volume
docker run --rm -v knight-data:/data -v $PWD:/backup alpine cp /data/knight.db /backup/

# restauration : replacer le fichier dans le volume puis redémarrer
```

## localStorage

Plus aucune source de vérité depuis l'itération 10 : il ne garde que les
préférences UI (`knight-cinematique`, `knight-compte`). Les fiches vivent en
SQLite ; export/import JSON reste disponible en secours (page Identité).

## Routes API

| Route | Description |
|---|---|
| `POST /api/login` | Sas : mot de passe → cookie HMAC |
| `GET/POST /api/comptes` | Liste / sélection de compte (cookie re-signé avec accountId) |
| `GET/PUT/DELETE /api/chevaliers` | CRUD fiches (garde scellement vérifiée côté API — 403 si édition interdite) |
| `PUT/GET /api/session` | Session de combat par compte (historique persisté) |
| `POST /api/logout` | Purge du cookie HMAC → retour au sas |

## À venir (it. 10 lot 6+)

- Migration réelle localStorage → serveur au premier login (import JSON proposé).
- Sauvegarde de la session de combat (debounce) + adversaires.
- ` Necromancer/Sarcophage` + générateur d'arme de prestige.


## Recette standard de déploiement (8 points — prompt v13 §2)

1. Login → « Qui joue ? » → l'accueil n'affiche que LES fiches du compte.
2. Écriture (PS −1) visible dans `GET /api/chevaliers?accountId=X`.
3. Recharge (F5) → état revenu du serveur.
4. Rebuild `deploy.sh` → fiche survit (volume).
5. Session de combat persistée (`sessions_combat`) — historique après reload.
6. Isolation : compte A ne voit jamais les fiches de B.
7. Bandeau « non sauvegardé » sur coupure API.
8. `./backup.sh` → `integrity ok`.


## Traçabilité « toute écriture → API » (prompt v15 §0)

Principe : un **subscriber unique** (`src/lib/sync.ts`, branché au montage du
layout) écoute TOUTE mutation du store et pousse :
- la **fiche active** → `PUT /api/chevaliers` (debounce 800 ms) ;
- la **session de combat** → `PUT /api/session` (debounce 300 ms).

Toutes les actions passent donc par l'API, y compris : création wizard
(`ajouterFiche`), achats d'équipement (`configurerLongbow`, `ajouterArme`),
capacités (`activerTypeWarrior`, `basculerGhost`, `utiliserImpulsion`,
`utiliserCapacitePE`, `reparerPA`, `activerGoliath`), XP (`ajouterXP`),
scellement/déverrouillage, jauges, dégâts, adversaire (via l'état de session).
Le générateur d'identité (fiche neuve `ajouterFiche`) est couvert par le même
subscriber dès l'ajout.

Vérification recette : créer un chevalier complet au wizard → `GET
/api/chevaliers?accountId=X` contient la fiche enrichie (armes, modules, XP).


## Backup GitHub hors site (prompt v16 §7)

1. Créer le repo privé : `curl -X POST -H "Authorization: Bearer $TOKEN" https://api.github.com/user/repos -d '{"name":"knight-sheet-backups","private":true}'`
2. Token : PAT fine-grained, scope `contents:write` sur CE repo uniquement — rotation périodique, jamais commité.
3. `deploy/backup-github.sh` : après `backup.sh`, push du snapshot daté (`knight-YYYYMMDD-HHMM.db`).
4. Cron quotidien à la suite du backup 03:30 : `30 3 * * * /opt/knight/backup.sh && /opt/knight/deploy/backup-github.sh /data/knight.db`
5. Rétention : historique de commits du repo (revert = restaurer un snapshot).


## Remise à plat (itération 17 — prompt v19)

**L'IA DevOps lancera elle-même le script** lors du déploiement de cette
version — aucune action manuelle de NunnuN :

1. Déployer la nouvelle version (le fichier `scripts/reset-db.mjs` est dans
   le repo).
2. **Lancer le reset** :
   ```bash
   node /opt/knight/scripts/reset-db.mjs /data/knight.db
   ```
   → RESET COMPLET : vide `chevaliers` / `adversaires` / `sessions_combat`
   ET `accounts` (zéro chevalier, zéro compte — on reprend réellement à
   zéro). Les comptes sont créés par les joueurs sur « Qui joue ? »
   (libre-service).
3. Redémarrer le conteneur.
4. Vérifier : au premier chargement, la modale « 🛠 Mise à jour effectuée »
   purge le localStorage (acquittement versionné `knight-migration-ack` —
   elle ne revient PAS au rechargement suivant) ; « Qui joue ? » affiche
   « Aucun compte encore — crée le tien » (0 compte en base).
5. Recette des 8 points de persistance à rejouer sur la base propre.

Compte-rendu attendu de DevOps : sortie du script (compte des lignes
supprimées par table), confirmation du redémarrage, résultat de la recette.


## Signature exacte de `DELETE /api/chevaliers` (recette, scripts)

Le `DELETE` lit les paramètres en **QUERY STRING** — un body (même
`{accountId, ficheId}`) renvoie **400 « paramètres manquants »** :

```bash
# OK — query string :
curl -X DELETE "https://<host>/api/chevaliers?accountId=<accountId>&id=<ficheId>"
# → {"ok":true}

# KO — body ignoré (message « paramètres manquants », 400) :
curl -X DELETE "https://<host>/api/chevaliers" -d '{"accountId":"…","ficheId":"…"}'
```

- `accountId` = id du compte propriétaire (isolation vérifiée côté API) ;
- `id` = **id de la fiche** (le champ `ficheId` n'existe pas dans la route).
Scripts de recette : utiliser la forme query string.

# Audit de câblage action UI → store → endpoint (IT. 21 §1, prompt v21-22)

Chaque ligne est prouvée par la garde de source des tests (315 tests) et par
les E2E Playwright (7 specs). Toute action passe par le subscriber sync
(`brancherSync()` dans le layout) qui pousse en PUT avec debounce 800 ms —
le bandeau « non sauvegardé » n’apparaît QUE sur un statut != 2xx ou une
exception (IT. 21 mise en garde 2 — le faux positif venait de la garde
scellement en liste POSITIVE, remplacée par la liste INVERSE
`CHAMPS_STRUCTURELS` : tout champ hors identité de création est de jeu).

- `activerCapacite` — Feuille — Capacités de classe → store + engine → PUT via sync (jauges)
- `activerModule` — Équipement › Mon armure — activer/désactiver → store (débit PE) → PUT via sync (modules/jauges)
- `ajouterXP` — Feuille — Ajouter des XP → store (paliers 150/200/250) → PUT via sync (gloire/xpJournal)
- `basculerArmure` — Combat — Déployer / Replier Guardian, Shrine, Watchtower → store + PUT via sync → PUT /api/chevaliers (armureDeployee)
- `basculerFavori` — Dés / Combat — ★ favoris → store → PUT via sync (fiche)
- `changerArmure` — Méta-armure — changement à la volée → store (classe suit la méta-armure, IT. 20) → PUT via sync (metaArmor/classe)
- `chargerFiche` — Accueil / Feuille → store → PUT via sync
- `declarerStyle` — Combat — postures → store → PUT via sync (conditions)
- `depenserContacts` — Attributs — dépense de contacts → store → PUT via sync (session)
- `depenserPEUsage` — Combat / Feuille — capacités → store → PUT via sync (jauges)
- `desinstallerModule` — Méta-armure — retirer un module → store → PUT via sync (modules)
- `deverrouiller` — Feuille — 🔓 Déverrouiller (modale custom IT. 21) → store (scelle: false) → PUT via sync (scelle)
- `dupliquerFiche` — Accueil — carte chevalier → store (persist + PUT via sync) → PUT /api/chevaliers
- `frapperAdversaire` — Combat — attaque → store + engine → PUT via sync (fiche + session)
- `installerModule` — Méta-armure — installer un module → store (slots vérifiés) → PUT via sync (modules)
- `journaliserJet` — Combat — chaque jet → store → PUT via sync (session)
- `memoriserOpposition` — Combat — opposition → store → PUT via sync (session)
- `monterAspect` — Attributs — liste déroulante aspect (IT. 21 §4/§5) → store (débit gloire + journal) → PUT via sync (aspects/gloire/xpJournal)
- `monterTrait` — Attributs — liste déroulante trait (IT. 21 §5) → store (débit gloire + journal) → PUT via sync (traits/gloire/xpJournal)
- `passerAuTourSuivant` — Combat — Tour suivant → store → PUT via sync (session)
- `payerMaintenanceShrine` — Combat — maintenance Shrine → store → PUT via sync (jauges)
- `poserImplant` — Identité — poser un implant → store → PUT via sync (conditions)
- `remplacerPersonnage` — Accueil / layout (chargement serveur) → store → —
- `resetCombat` — Combat — Reset combat → store → PUT via sync (session)
- `setChoixDerive` — Attributs — valeurs dérivées au choix → store → PUT via sync (choixDerivees)
- `subirDegats` — Combat — Encaisser → store → PUT via sync (jauges/conditions)
- `supprimerFiche` — Accueil — carte chevalier → store + DELETE via sync → DELETE /api/chevaliers?accountId&id
- `testerEspoir` — Combat — Test d’espoir → store → PUT via sync (jauges/PEs)
- `tirerBlessureAgonie` — Combat — blessures → store → PUT via sync (conditions)
- `utiliserHeroisme` — Header — Héroïsme → store → PUT via sync (jauges)

## Carte page → sections (v27 §6 — mise à jour v28 it. 25)

Après les refontes v27 et l'itération 25 (v28), chaque page porte ces sections :

| Page | Sections |
|---|---|
| ⚔ Combat | Valeurs défensives (lecture seule) · Le {Classe} attaque (armes équipées, **trait de combo — base grisé**, opposition, jet, **bouton « Porter les dégâts »** — plus d'application auto) · Style de combat · **Héroïsme rapide (Carte du destin)** — v28 E4 : bloc « tours » SUPPRIMÉ (suivi interne au store, Reset combat re-arme le 1er tir gratuit Watchtower) · Historique des jets · Encaissement · **Capacités d'armure** (Shrine/Watchtower/Goliath/modes Psion — la SEULE section Méta-Armure qui reste, PUT 200 vérifié v28 bug 1) · **Slots + modules installés** (catalogue d'achat ABSENT) · Opposition (panneau adversaire) · Reset combat |
| 🎲 Dés | Selects Base/Combo — **tri : aspect (Chair, Bête, Machine, Dame, Masque) puis alphabétique dans chaque aspect** · base grisé dans la colonne Combo · difficulté · OD · jet · favoris · historique |
| 📜 Feuille | Sceller/Déverrouiller · Cinématique · **Widget XP/PG (v28 E8 : DEUX monnaies — XP = progression 5×/2× p.108, PG = équipement ; journal étiqueté)** · Valeur du chevalier · **Équipements possédés (armes + modules, filtre par type)** · **Armure en LECTURE SEULE** (changement déplacé en ⚒) · Identité · **Personnage (accordéon replié en bas — baisses limitées à actuel−1, **Overdrives achetables v28 E7**)** — plus de section Capacités, plus de Méta-armure/catalogue |
| ⚒ Équipement | PG + recherche · **filtres type + sous-catégories (v28 E5 : 1 main / 2 mains / distance / grenades ; modules = catégories digest p.130) + rareté + palier** (objets interdits visibles, grisés, avec la raison) · **tri alphabétique + modale de description agrandie au clic (v28 E5)** · Mon armure (modules installés) · **Changer de méta-armure (modale de confirmation — déplacé de la Feuille) · Devenir Necromancer (Sarcophage — modale IRRÉVERSIBLE v28 E6)** · Catalogue d'armes · Modules & améliorations · Reliques d'espoir · Modules de prestige |
| 📖 Identité | Tarot, motivations, état, implants (inchangé) |
| 🧙 Attributs | Matrice 5 aspects × 15 caractéristiques — **baisse limitée à actuel−1** (accordéon « Personnage » de la Feuille) |

## Correctif it. 24 §4 — réconciliation `classe ← metaArmor.modele`

Les fiches créées avant le tranchage « la classe suit la méta-armure »
(IT. 20 §1) portent une `classe` héritée de la fiche neutre (« paladin »
par défaut) qui peut diverger de `metaArmor.modele` — symptomatique
constatée par NunnuN : « PSION vs paladin » sur une fiche de test.

**Exécution (par DevOps, après déploiement) :**

```bash
# 1. Dry-run : rapport sans écriture (toujours d'abord)
node /opt/knight/scripts/reconcilier-classe.mjs

# 2. Si fiches à corriger : application (backup .bak horodaté créé automatiquement)
node /opt/knight/scripts/reconcilier-classe.mjs --apply
```

- **Idempotent** : le 2e passage ne modifie rien (0 à corriger).
- **Source de vérité** : `metaArmor.modele` (la méta-armure équipée).
- **Sécurité** : dry-run par défaut ; `--apply` est explicite ; backup
  `.bak-<horodatage>` AVANT toute écriture (VACUUM INTO — cohérence WAL) ;
  les fiches sans metaArmor ou avec un modele inconnu sont ignorées avec
  un avertissement.

## Itération 25 (v28) — matrice QA + recette 8 points à jour

**Livrables** : bugs 1+2+3 · E7+E8 (XP ≠ PG, Overdrives achetables) ·
E5+E6 (catalogue, modale description, Necromancer modale) · E4 (bloc
tours retiré). Design global (E9) : PROPOSITIONS EN ATTENTE de
validation avant implémentation.

**Recette des 8 points de persistance (adaptée v28)** :
1. Login → « Qui joue ? » → fiches du compte uniquement.
2. Écriture visible dans `GET /api/chevaliers?accountId=X` — v28 : vérifier
   JAURES **et** le widget XP/PG (+XP ne touche pas la gloire, +PG ne
   touche pas l'XP — journal étiqueté `monnaie`).
3. F5 → état du serveur (jauges header cohérentes avec l'armure portée —
   v28 bug 2).
4. Rebuild `deploy.sh` → fiche survit (volume).
5. Session de combat persistée — historique après reload.
6. Isolation A / B intacte.
7. Bandeau « non sauvegardé » UNIQUEMENT sur échec réseau/500 — v28
   bug 1 : le toggle Shrine/Watchtower sur fiche scellée NE PROVOQUE PLUS
   le bandeau (PUT 200, garde API diff metaArmor sans `capacites`).
8. `./backup.sh` → `integrity ok` ; backup réconciliation via VACUUM INTO.

**Matrice QA v28 (scénarios de recette)** :

| # | Scénario | Preuve attendue |
|---|---|---|
| Q1 | Fiche Paladin scellée → toggle Shrine | PUT 200, bandeau ABSENT, `GET` montre capacites.active=true |
| Q2 | Fiche Paladin scellée → toggle Watchtower | PUT 200, PE déduit (FAQ p.455) |
| Q3 | Fiche scellée → PUT qui change metaArmor.modele | 403 (garde structurelle INTACTE) |
| Q4 | Changement d'armure (module modale, ⚒) | header PA/PE/CdF = totaux NOUVELLE armure immédiatement |
| Q5 | Grand écran ≥1280px (Feuille, Dés, Combat, ⚒) | conteneur pleine largeur (règle CSS GLOBALE, 1 règle) |
| Q6 | Feuille : +XP 50 puis +PG 30 | XP 50 / PG 30 indépendants ; journal « +50 XP », « +30 PG » |
| Q7 | Montée trait (XP insuffisante) | refus « Il te manque N XP » — la gloire n'est PAS débitée |
| Q8 | Achat OD niv 1 puis niv 2 (gloire 40) | −10 puis −30 PG, niveaux [1,2] ; niv 3 → refus « 300 PG cumulés » |
| Q9 | Achat arme avancée avec 50 PG | bouton GRISÉ « 100 PG cumulés requis » (digest l.595) |
| Q10 | ⚒ : sous-catégorie « 2 mains » | Longbow visible, pistolets absents ; « grenades » → lance-grenades |
| Q11 | ⚒ : clic sur un objet | modale description COMPLÈTE (≥16px, jamais tronquée) |
| Q12 | ⚒ : Devenir Necromancer | modale d'irréversibilité AVANT application ; Annuler → fiche intacte |
| Q13 | Combat : bloc tours | aucun « Tour suivant » visible ; Carte du destin présente ; Reset combat → 1er tir Watchtower re-armé |
| Q14 | Non-régression | 375 tests verts + 10 E2E verts après chaque livraison |

## v29 LOT 1 — fixes recette (source : knight-lot-v29-uiux-assaut-recette.md §3)

**Validé NunnuN, livré en 1 lot avant la refonte UI/UX « Visière ».**
Règle d'or respectée : AUCUNE modif de modèle de données ni d'endpoints.

- **§0 Accueil** : les comptes marqués « (test) » (mark-test-accounts.mjs) sont
  masqués sur « Qui joue ? » (filtre liste + état vide sur les comptes VISIBLES) ;
  les boutons Exporter/Dupliquer sont retirés des cartes (regroupés dans le
  menu ⋮ au LOT 5) — Supprimer reste seul.
- **§1 Wizard** : 2-3 lignes d'explication par étape (archétype, lames de tarot +
  aide au choix, haut fait, blason, méta-armure, section, motivations) ;
  popup de DÉTAIL au clic sur chaque valeur — le choix ne part qu'au bouton
  « Choisir » (validation avant de continuer) ; motivations par défaut =
  « À décider avec le MJ » (plus les textes de l'exemple), champs libres
  éditables ensuite sur la Feuille (onglet Identité, majIdentite — garde
  scellement standard).
- **§2 Bugs** : filtre « Tir » corrigé sur les 2 écrans — cause : comparaison
  brute `a.type === 'tir'` alors que le type du modèle est 'distance' (mapping
  'tir' → 'distance' appliqué) ; équiper/déséquiper possible DEPUIS la Feuille
  (même action store que l'Équipement : `equiperArme` + `validerEquipement`,
  refus explicite « Équipement impossible — … », bandeau visible collant).
- **§3 Combat** : le bloc encaissement vit dans un Accordion replié par
  défaut (« ◈ Le {Classe} encaisse — dégâts → CdF → PA tranches 5 → PS ») ;
  la mécanique (subirDegats) est inchangée.
- **§4 Équipement** : accordéon « Vestiaire — armements acquis » EN TÊTE
  (source unique = catalogue filtré `possedees` — aucune liste dupliquée,
  badge ACTIF/réserve) ; « Changer de méta-armure » et « Devenir
  Necromancer » déplacés en DERNIER (après Modules de prestige).

**Garde de qualité** : `env -u PYTHONPATH` pour tests/serveurs · tsc strict ✓ ·
**393 tests verts** (9 nouveaux) · **10 E2E verts** · sync.ts / scellement /
garde API intacts · matrice QA v28 (Q1-Q14) et recette 8 points toujours la
référence de persistance.

## v29 LOT 2 — Fondations « Visière » + Shell global (kit UI/UX)

- **Fondations** : 3 polices via next/font (Chakra Petch display · Inter corps ·
  JetBrains Mono chiffres `.chiffres` + tabular-nums) ; tokens Visière posés
  dans la base (`--bg-main #07090D`, panneaux `#10151E`, contrôles `#161D29`,
  `--gold-camelot #F5B82E`) — l'accent reste porté par data-theme (thèmes
  d'armure) ; habillage CRT v28 PURGÉ (scanlines, vignette, grille-arcade,
  panneau-borne, rivets → remplacés par .micro-grille 3,5 %, .panneau,
  .chanfrein, .hud-brackets) ; CTA primaire = Or Camelot PLEIN texte noir
  (WCAG AA) ; Lucide branché (lucide-react), zéro émoji système dans TabBar/
  GaugeBar, glyphes anti-tofu v28 retirés.
- **Slim HUD** (~92px) : rangée 1 identité compacte (nom · classe · palier,
  icône Lucide si scellée, menu compte) ; rangée 2 = 4 jauges PS/PA/PE/ESP en
  1 TAP → tiroir (bottom sheet) avec réglage +/− complet — Héroïsme rejoint le
  tiroir ESP ; badge doré **+N** sur dépassement (cur > max) ; bouton
  « Encaisser » ouvre le calculateur à APERÇU LIVE : moteur PUR `applyDamage`
  → Brut − CdF → PA encaissés → débordement PS + secousse tranches de 5 +
  prévision PA/PS, **toggle Perce-armure** (PA ignorés) ; application via
  `subirDegats` (mécanique inchangée) ; en-tête allégé « Bienvenue » conservé
  pour les comptes sans fiche ; dérivées conservées sur ≥1024px.
- **Barre nav** : h-16 (64px) + `env(safe-area-inset-bottom)` ; **filet
  supérieur OR #F5B82E** sur l'onglet actif (au lieu du liseré cyan) ;
  icônes Lucide (Home/ScrollText/Swords/Dices/Backpack) ; **fix état grisé
  d'Équipement** : l'onglet est actif sur /personnage/materiel (redirect) ET
  /personnage/equipement.
- Garde : `v29-lot2-visiere-fondations.test.ts` (10 gardes) remplace la garde
  CRT v28 (`v28-e9-design-crt.test.ts` SUPPRIMÉ — Direction A purgée).

## v29 LOT 3 — Combat + Dés (kit, maquette « Visière Tactique Combat »)

**Combat — module d'attaque hud-brackets :**
- Ruban défensif 1 ligne : Déf / Réa / Init / CdF + badge mods du style actif.
- Cartes armes de l'« Arsenal de déploiement » : nom + étiquette **`Moy. X`**
  (moteur pur `moyenneDegats()` : 3,5/D6 + bonus fixe + Force si contact) +
  **badges d'effets CLIQUABLES** → feuille de RÈGLE (annexe 2, p.414+ :
  perce armure, pénétrant, choc, parasitage, dispersion, ultraviolence,
  lourd, deux mains, grenade, chevrotine, accurate, volatil — dictionnaire
  `src/data/effets-regles.ts`).
- **Style en TIROIR** : carte « Style de combat » + bouton Changer → bottom
  sheet (favoris ★ en tête, bonus/malus affichés) — la section autonome est
  retirée.
- Combinaison du jet : Base (Arme) en dur + **Combo ▾** (2 slots, trait de
  base grisé — 2 traits DISTINCTS p.76-78 conservés).
- **Switch opposition** pilule custom (zéro checkbox native) + **STEPPER**
  − / valeur / + pour le seuil MJ (zéro input numérique).
- **Puces OD** : diode carrée cyan + `+X auto`, clic = désactive pour le jet —
  moteur étendu `computeAttack({ odsDesactives })` (pure) ; OD 0 = estompée.
- **POOL TOTAL : XD6 + N auto** → CTA **chanfreinée** Or Camelot « Lancer
  l'attaque (XD + N) ».
- **Résultat en BOTTOM SHEET** : D6 **pairs SURLIGNÉS**, Touche/Rate, relance
  exploit, Porter les dégâts (violence) + **dégâts lancé/moyenne**
  (« jet ou moyenne basse p.89 »).
- TOAST discret partout (jamais alert()) — blessure agonie, test d'espoir,
  usages héroïsme ; encaissement : toggles pilule custom.
- Moteur pur étendu (aucune règle changée) : `moyenneDegats`, option
  `odsDesactives` sur `computeAttack`, dictionnaire `effets-regles`.

**Dés :**
- **Favoris EN TÊTE** : les combos ★ se rechargent d'un tap (base + combo).
- Slots BASE / COMBO conservés (trait de base grisé).
- **Stepper difficulté** − / valeur / + (max 12).
- **Puces OD** : diode carrée, bascule au clic, **OD 0 estompée**.
- **« Secouer pour lancer »** : icône vectorielle Lucide `Vibrate` (zéro émoji)
  + toast discret (plus d'alert()).
- CTA lancer : chanfrein Or Camelot plein.

Garde : `v29-lot3-combat-des.test.ts` (13 gardes + 3 scénarios moteur) ·
**410 tests verts** · **10 E2E verts** (ops-opposition mis à jour sur le
switch/stepper/bottom-sheet) · tsc strict ✓ · aucune logique métier changée.

## v29 LOT 4 — Feuille + Équipement en 2 sous-onglets (kit UI/UX)

**Feuille** :
- Barre chanfreinée : « **Fiche de jeu** » (défaut) / « **Évolution & Réglages** »
  (onglet actif = Or Camelot plein, texte noir).
- **Fiche de jeu** : grille de jeu — dérivées (Déf/Réa/Init/CdF/Contacts) +
  **5 ASPECTS en grilles 3 col**, chaque trait affiché avec **badge OD**
  (diode cyan + niveau) ; **TAP sur une carac → lanceur de dés PRÉ-REMPLI**
  (/personnage/des?base=X — lecture URL locale, zéro endpoint) ; ensuite
  Équipements possédés (LOT 1 : filtre tir→distance, équiper/déséquiper),
  armure en lecture seule, Personnage, Identité.
- **Évolution & Réglages** : scellement (Sceller/Déverrouiller + modales),
  cinématique, widget XP/PG + journal, valeur du chevalier — **XpWidget en
  TOAST discret (plus d'alert())**.
- Dés : lit `?base=X` pour préremplir le slot BASE.

**Équipement** :
- Barre chanfreinée : « **Mon Armure** » (défaut) / « **Armurerie** ».
- **Mon Armure** : état de l'armure + **modules ON/OFF avec coûts PE**
  (activerModule — même action store que Combat).
- **Armurerie** : recherche textuelle + filtres catégorie + **rareté en
  CARROUSEL horizontal** (puces rondes shrink-0) ; Vestiaire en tête (LOT 1) ;
  Catalogue armes + modules ; **Changer de méta-armure + Devenir Necromancer
  TOUJOURS EN DERNIER** (LOT 1 §4 conservé, ordre vérifié par test).

Garde : `v29-lot4-feuille-equipement.test.ts` (7 gardes) · **417 tests verts**
· **10 E2E verts** (scellement + achat mis à jour sur les nouveaux sous-onglets)
· tsc strict ✓ · build ✓ · aucune modif modèle de données ni endpoint.

## v29 LOT 5 — Entrée & profils (kit UI/UX) — REFONTE v29 COMPLÈTE

- **Connexion** : sas en repères visière (`hud-brackets`) + micro-grille,
  CTA **`ENTRER`** = Or Camelot PLEIN chanfreiné, texte noir (coins nets,
  plus de rayon uniforme).
- **Qui joue ?** en **cartes profil** : monogramme (carré chanfreiné Or,
  initiale), compteur de chevaliers par compte via le GET existant
  (`/api/chevaliers?accountId=` — accord singulier/pluriel : « 1 chevalier »
  / « 3 chevaliers »), chevron Lucide. Comptes « (test) » toujours masqués.
- **Mes Chevaliers (accueil)** : **liseré 3px couleur d'armure** (gauche),
  **métadonnées #CBD5E1**, tap sur la carte = Jouer ; **menu ⋮** (Lucide
  MoreVertical) regroupant **Dupliquer** (store `dupliquerFiche`, retour
  toast) / **Exporter** (téléchargement JSON local) / **Supprimer** (modale
  de confirmation + DELETE serveur conservés). Le bouton Supprimer isolé
  disparaît de la carte.
- **Passe 360/375px** : cartes truncate + min-w-0, HUD = swipe horizontal
  toléré UNIQUEMENT (kit), barre de nav h-16 + safe-area déjà posée.
- Audit Lighthouse AA : **non exécuté** (aucun binaire Chrome Lighthouse
  disponible dans l'environnement — à passer par NunnuN sur le déploiement).
  Passes AA déjà vérifiées par gardes : CTA noir sur Or (≈10:1), texte
  #CBD5E1 sur #10151E (≈12:1), aucun #555/#666.

Garde : `v29-lot5-profils.test.ts` (7 gardes) · **421 tests verts** ·
**10 E2E verts** · tsc strict ✓ · build ✓ · aucun endpoint ni modèle modifié.

## v29 LOT 6 — PAGE « MODE ASSAUT » (règles maison NunnuN, brief §4) — REFONTE v29 COMPLÈTE

- **Moteur pur** `src/engine/assaut.ts` + données `src/data/assaut.ts` :
  touches → coches (1 touche standard = 1 coche), +1 coche en **OU**
  (décision MJ : Moy. ≥ 25 OU 3+ excédentaires OU effet lourd),
  **immunité des LOURDS** ignorée avec perce-armure, effets simplifiés
  (dispersion/ultraviolence → sbire voisin auto · choc/parasitage →
  pas de riposte), taxe de horde = 1 dégât fixe par cible debout.
- **Page /personnage/assaut** (entrée : bouton ⚔ Combat) :
  - **Timeline de 5 minutes** (1 tour = 1 minute) + **horloge
    d'incidents** : 1 minute = 1 incident majeur (5 dilemmes maison) ;
  - **Carte des 5 zones interconnectées** avec équivalences de portée
    (même zone = contact · adjacente = moyenne · 2 = longue · 3+ =
    lointaine) ; **ennemis en coches** [ ] / [ ][ ] / [ ][ ][ ]
    (sbire/moyen/lourd), cochées/barrées au tap ;
  - **Module de frappe hud-brackets** : arme équipée réelle + cible,
    jet RÉEL via computeAttack + jetComplet (difficulté de masse 2),
    résultat en **bottom sheet** → bouton « Marquer X coche(s) »
    (moteur pur touchesVersCoches — zéro calcul dans le composant) ;
  - **Fin de minute : taxe de horde en CHOIX DU JOUEUR** (décision MJ) —
    encaisser (applyDamage moteur : CdF absorbe le reste) **ou**
    esquiver (2 PE via depenserPEUsage) ;
  - **Zoom avant boss** : toggle danger passif −5 PA par minute
    (zones non nettoyées) + bouton « Règles complètes » → ⚔ Combat ;
  - microcopie : coûts PE/OD **une fois par minute**, AUCUNE action
    mineure (décision MJ) ; toast discret, jamais alert().
- Zéro modif de modèle de données ni d'endpoint : l'état de la table
  (zones/ennemis/minutes) vit en page, les jauges/PE passent par les
  actions du store existantes.

Garde : `v29-mode-assaut.test.ts` (7 scénarios — chaque décision MJ a son
test) · **428 tests verts** · **10 E2E verts** · tsc strict ✓ · build ✓.

## v29 FIX DEVOPS — 6 régressions du NO-GO (relecture 2026-12-12, rapport it.1 §v29)

Correspondance ligne à ligne avec le rapport :
1. **« Qui joue ? » 0 chevalier** — `GET /api/comptes` renvoie désormais
   `nbChevaliers` (COUNT SQL `GROUP BY account_id` dans `src/lib/db.ts` →
   `nbChevaliersParCompte()`) ; quijoue lit cette charge (UN SEUL appel) —
   l'ancien fetch `/api/chevaliers?accountId=` par compte tombait en
   401 `account_required` avant tout choix → toutes les cartes à 0.
2. **Équipement muet sur Activer/Désactiver** — le bandeau `{message}` est
   remonté AU-DESSUS des deux sous-onglets (l'ancien n'était rendu que
   dans l'onglet armurerie) ; rendu unique vérifié par test.
3. **Mode Assaut : moteur contourné** — taxe de horde et danger passif
   boss passent par `subirDegats` (recalcul `derived` + fold d'armure à
   0 PA) — plus d'`applyDamage` + `setState` brut ; **coches en vrais
   toggles** (clic = coche/décoche, `Math.min(max)`), carte de zone en
   `<div role="button">` (plus de `<button>` imbriqués, plus de
   validateDOMNesting).
4. **Favoris string[]** — Dés : `favoris` traité comme `string[]`
   (`includes`, `startsWith('combo:')`), `estFavori` réparé, bloc
   « Favoris en tête » réellement rendu ; Combat : favori combo
   `base+combo` → `setComboOverride(c.split('+')[1])` (l'ancien cast
   direct donnait `traits['combat+force']` → nbDes NaN).
5. **Polices** — `.font-display` consomme `var(--font-display)` et
   `body` consomme `var(--font-body)` (Chakra Petch/Inter utilisées au
   lieu du poids mort).
6. **Motivations** — indexation PAR RANG (`slice(0, i).length`) +
   remplacement SUR PLACE (plus de filter/push → plus de réordonnage,
   le vœu du blason reste à sa place).
7. **Divers** — portée des zones par **parcours du graphe (BFS)**
   (`distanceZones`, plus de différence d'index) ; `taxeLeveeParEffet`
   supprimé (dead export) ; le `//` rendu en texte visible dans la
   Feuille est un commentaire JSX ; toasts à **auto-dismiss 4 s**
   (`components/ui/Toast.tsx`, appliqué assaut/combat/dés/feuille/
   accueil) ; glyphes `◈`/`☠` remplacés (risque tofu) ; compteurs
   DEVOPS corrigés (« 7 gardes » lot 4, « 7 scénarios » assaut).

Garde : `v29-fix-devops.test.ts` (16 tests — un par fix + divers) ·
**444 tests verts** · **10 E2E verts** · tsc strict ✓ · build ✓.
SHA corrigé pour gate devops : **voir git log (HEAD)**.
