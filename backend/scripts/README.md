# Script de backup Fest'n Breizh

## Utilisation

```bash
# Depuis le dossier backend
npm run backup          # Backup complet : MongoDB + médias ImageKit téléchargés
npm run backup:light    # Backup sans les médias (JSON + métadonnées uniquement)

# Ou directement
node scripts/backup.js                  # backup complet (par défaut)
node scripts/backup.js --no-media       # sans téléchargement des médias
node scripts/backup.js --output /chemin # dossier de sortie personnalisé
```

## Destination par défaut

Les backups sont écrits dans `~/Documents/fnb-backups/` — **hors du dépôt git**, à côté du repo `fnb/`.

## Ce qui est sauvegardé

| Donnée | Format | Dossier dans l'archive |
|--------|--------|------------------------|
| Collections MongoDB | JSON par collection | `mongodb/` |
| Fichiers ImageKit (liste) | JSON | `imagekit/files.json` |
| Médias ImageKit | fichiers binaires | `imagekit/media/` |
| Template .env (valeurs masquées) | texte | `.env.template` |

## Archive

`fnb-backups/festnbreizh-backup-YYYY-MM-DDTHH-MM-SS.tar.gz`

## Variables requises (.env à la racine du repo)

- `MONGO_URI` — URI MongoDB Atlas
- `IMAGEKIT_PUBLIC_KEY` — clé publique ImageKit
- `IMAGEKIT_PRIVATE_KEY` — clé privée ImageKit
- `IMAGEKIT_URL_ENDPOINT` — endpoint ImageKit (optionnel)

## Restauration

```bash
# Extraire l'archive
tar -xzf festnbreizh-backup-XXXX.tar.gz

# Les collections MongoDB sont dans backup-XXXX/mongodb/*.json
# Les médias ImageKit sont dans backup-XXXX/imagekit/media/
```
