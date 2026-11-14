# L’envers

Site éditorial réalisé avec Next.js, avec des pages historiques HTML/CSS/JavaScript servies depuis `public/legacy`, et Supabase pour les données, l’authentification et les images.

## Développement local

Prérequis : Node.js 22 et npm.

```sh
npm ci
```

Copie `.env.example` vers `.env.local`, renseigne les variables nécessaires, puis démarre Next.js :

```sh
npm run dev
```

Le serveur affiche l’adresse locale à ouvrir. Pour vérifier une version de production :

```sh
npm run build
npm start
```

## Structure du projet

- `app/` : pages Next.js et routes API.
- `lib/` : utilitaires serveur et intégration Supabase.
- `public/legacy/` : interface éditoriale, styles, scripts et images statiques.
- `supabase/migrations/` : schéma SQL versionné.
- `supabase/seed.sql` : données éditoriales d’initialisation.
- `.env.example` : noms des variables attendues, sans secrets.

## Configuration des services

Renseigne ces valeurs dans `.env.local` en développement et dans les variables d’environnement de l’hébergeur en production :

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `FOOTBALL_DATA_API_KEY`

Ne publie jamais `.env.local` ni une clé privée. La clé `SUPABASE_SERVICE_ROLE_KEY` est strictement serveur et ne doit pas recevoir le préfixe `NEXT_PUBLIC_`. Si une clé a été exposée, révoque-la et génère-en une nouvelle.

Pour initialiser Supabase, exécute la migration dans `supabase/migrations/`, puis importe `supabase/seed.sql`. Pour régénérer ce dernier après modification des données locales :

```sh
npm run supabase:seed:generate
```

L’administration est protégée par le rôle `admin_users`. Les instructions d’ajout du premier administrateur se trouvent dans le SQL d’initialisation et dans les paramètres Supabase du projet.

## Publication sur GitHub et hébergement

GitHub sert à héberger le code source; il ne lance pas à lui seul les routes dynamiques Next.js, les API ou l’administration. Pour rendre le site accessible, publie le dépôt sur GitHub puis connecte-le à un hébergeur compatible Next.js (par exemple Vercel ou un serveur Node.js). Configure les variables d’environnement ci-dessus chez cet hébergeur et applique la migration Supabase avant la mise en production.

Le workflow `.github/workflows/ci.yml` vérifie automatiquement le build à chaque push et pull request vers `main`. Les dépendances sont verrouillées par `package-lock.json`; le dossier généré `.next/` et les secrets locaux sont exclus du dépôt par `.gitignore`.

Pour préparer et envoyer les fichiers :

```sh
git add .
git status
git commit -m "Préparer le site L’envers"
git push -u origin main
```

Le dépôt local peut déjà être relié à GitHub. Vérifie l’adresse avec `git remote -v`; si aucune adresse `origin` n’est configurée, crée un dépôt GitHub vide puis ajoute son URL avec `git remote add origin https://github.com/TON-COMPTE/TON-DEPOT.git`.

Avant le commit, vérifie que `.env.local`, `node_modules/` et `.next/` ne sont pas inclus dans `git status`. Ne pousse jamais de clé privée ou de fichier contenant des secrets.
