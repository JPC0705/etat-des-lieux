# État des lieux

Application web installable (PWA) pour réaliser les états des lieux d'entrée et de sortie d'un logement **meublé**, entièrement hors ligne : inventaire par pièce, photos, compteurs, clés, comparaison entrée/sortie, signatures au doigt, PDF officiel avec empreinte SHA-256, sauvegarde .zip pour passer du téléphone à l'ordinateur.

Aucune donnée ne quitte l'appareil : tout est stocké dans le navigateur (IndexedDB).

## Démarrer sur le Mac

```bash
npm install
npm run dev          # http://localhost:5173
```

## Tester sur le téléphone Android (même Wi-Fi)

```bash
npm run dev:tel      # HTTPS local, certificat auto-signé
```

Ouvrir dans Chrome l'adresse `https://192.168.x.x:5173` affichée dans le terminal, puis « Paramètres avancés › Continuer vers le site ». Le HTTPS est obligatoire : l'empreinte SHA-256 et les identifiants utilisent des API réservées aux pages sécurisées.

Pour **installer** l'application sur l'écran d'accueil et l'utiliser hors connexion, il faut la publier sur un hébergement HTTPS (Netlify, Cloudflare Pages ou GitHub Pages) : `npm run build` produit le dossier `dist/` à publier. Seul le code est publié, jamais les données.

## Vérifier

```bash
npx tsc -b                # typage
npm run test:parcours     # parcours complet dans Google Chrome : entrée, sortie, écarts, PDF, sauvegarde
```

Les captures d'écran et les PDF du test sont écrits dans `tests/resultats/`.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `src/db.ts` | Modèle de données et base locale (Dexie) |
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
