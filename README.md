# État des lieux

Application web (installable sur le téléphone) pour réaliser les états des lieux d'entrée et de sortie d'un logement **meublé**, avec les données en ligne dans Supabase : inventaire par pièce, photos, compteurs, clés, comparaison entrée/sortie, signatures au doigt, PDF officiel avec empreinte SHA-256, mêmes données sur le téléphone et l'ordinateur.


## Données : Supabase

Depuis la version 0.6.0, l'application est en ligne : les données sont dans une base Supabase (table `donnees`), les photos et les PDF signés dans le stockage Supabase (seau privé `fichiers`). Chaque compte ne voit que ses propres données (règles RLS). Il n'y a plus de mode hors connexion.

### 1. Créer le projet Supabase (une fois)

1. Sur [supabase.com](https://supabase.com), créez un projet (région Europe, par exemple Paris ou Francfort).
2. **SQL Editor › New query** : collez le contenu de `supabase/schema.sql`, puis **Run**.
3. **Project Settings › API** : notez la **Project URL** et la clé **anon public**.
4. Recommandé : **Authentication › Sign In / Providers › Email**, désactivez « Confirm email » le temps de créer votre compte, puis désactivez « Allow new users to sign up » une fois votre compte créé, pour que personne d'autre ne puisse s'inscrire.

### 2. Lancer sur le Mac

```bash
cp .env.example .env.local   # puis remplir l'URL et la clé anon
npm install
npm run dev                  # http://localhost:5173
```

Au premier lancement, touchez « Première fois : créer mon compte ». Pour récupérer les données de l'ancienne version hors ligne : écran **Compte et sauvegarde › Copier dans mon compte** (sur chaque navigateur qui en contient), ou **Importer** une sauvegarde .zip exportée du téléphone.

### 3. Mettre en ligne (Netlify)

1. Poussez le code sur GitHub (dépôt `etat-des-lieux`).
2. Sur [netlify.com](https://app.netlify.com) : **Add new site › Import an existing project › GitHub**, choisissez le dépôt. Les réglages de build sont lus dans `netlify.toml`.
3. **Site configuration › Environment variables** : ajoutez `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`, puis relancez le déploiement.
4. Ouvrez l'adresse `https://….netlify.app` sur le téléphone Android : Chrome propose « Installer l'application ».

La clé anon est faite pour être publique : la sécurité repose sur les règles RLS du schéma.

## Vérifier

```bash
npx tsc -b                # typage
npm run test:parcours     # parcours complet dans Google Chrome, avec un faux Supabase en mémoire : compte, bail, entrée, sortie, PDF, second appareil
```

Les captures d'écran et les PDF du test sont écrits dans `tests/resultats/`.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `src/db.ts` | Modèle de données et tables |
| `src/lib/store.ts` | Accès à Supabase : chargement des données du compte, envoi des modifications, fichiers, temps réel |
| `src/lib/live.ts` | `useLiveQuery` : rafraîchit les écrans à chaque modification |
| `supabase/schema.sql` | Table, règles d'accès et stockage à créer dans Supabase |
| `src/templates.ts` | Modèles de pièces, 11 éléments obligatoires du meublé, compteurs et clés par défaut |
| `src/lib/model.ts` | Création, document complet, écarts entrée/sortie, contrôle des mentions, verrouillage |
| `src/lib/pdf.ts` | PDF officiel (pdf-lib), partage et téléchargement |
| `src/lib/photo.ts` | Réduction des photos (1600 px, JPEG 0,7) et horodatage |
| `src/lib/backup.ts` | Export et import de la sauvegarde .zip |
| `src/lib/bail.ts` | Bail meublé : rubriques du contrat type, préremplissage, contrôles, montant en lettres, PDF avec l'état des lieux d'entrée en annexe |
| `src/pages/` | Un fichier par écran |
| `src/components/ui.tsx` | Composants communs : écran, champs, photos, signature |

## Exigences couvertes (cahier des charges)

- Lot 1 : F1 à F4, F6 à F10 (le type non meublé est prévu mais non traité en V0)
- Lot 2 : F11 à F14, F16 à F18 ; F13 (commentaires rapides) et F15 (dictée par le clavier)
- Lot 3 : F23 à F26, F28, F29, F31, sauvegarde .zip
- Lot 4 : F19 à F21, F30, F32

Bail meublé : bouton « Nouveau bail » sur chaque logement, avant même l'état des lieux (équipements repris de l'inventaire) ; l'état des lieux d'entrée signé s'y rattache automatiquement et est joint au PDF « bail + état des lieux » (contrat type du décret n° 2015-587, avec identifiant fiscal et dépenses d'énergie estimées), signatures « Lu et approuvé », bail verrouillé avec empreinte.

Pas encore faits : F5 (duplication), F22 (grille de vétusté), F27 (avenant), code de verrouillage, suppression RGPD automatique.

Le contenu légal du PDF est à faire valider par un professionnel (ADIL, notaire) avant le premier usage réel.
