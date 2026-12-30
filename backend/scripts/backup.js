#!/usr/bin/env node
/**
 * Script de backup complet du site Fest'n Breizh
 *
 * Ce script sauvegarde :
 *   1. Toutes les collections MongoDB (export JSON)
 *   2. Les métadonnées des fichiers ImageKit (liste + URLs)
 *   3. Les médias ImageKit téléchargés (par défaut, --no-media pour ignorer)
 *   4. Le fichier .env (masqué dans l'archive)
 *
 * Usage :
 *   node scripts/backup.js                  # backup complet (MongoDB + médias ImageKit)
 *   node scripts/backup.js --no-media       # backup sans télécharger les médias
 *   node scripts/backup.js --output /chemin # choisir le dossier de sortie
 *
 * Par défaut, les backups sont écrits dans ~/Documents/fnb-backups/ (hors git).
 *
 * Variables requises (dans .env) :
 *   MONGO_URI              - URI de connexion MongoDB
 *   IMAGEKIT_PUBLIC_KEY    - Clé publique ImageKit
 *   IMAGEKIT_PRIVATE_KEY   - Clé privée ImageKit
 *   IMAGEKIT_URL_ENDPOINT  - Endpoint ImageKit (optionnel)
 */

import mongoose from 'mongoose'
import { MongoClient } from 'mongodb'
import ImageKit from 'imagekit'
import dotenv from 'dotenv'
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BACKEND_DIR = path.resolve(__dirname, '..')
const PROJECT_DIR = path.resolve(BACKEND_DIR, '..')
// Le .env est à la racine du repo fnb (un niveau au-dessus du projet)
const REPO_ROOT = path.resolve(PROJECT_DIR, '..')
const ENV_PATH = fs.existsSync(path.resolve(PROJECT_DIR, '.env'))
  ? path.resolve(PROJECT_DIR, '.env')
  : path.resolve(REPO_ROOT, '.env')

// ─── Parsing des arguments ───
const args = process.argv.slice(2)
// Par défaut on télécharge les médias ImageKit ; --no-media pour désactiver
const DOWNLOAD_MEDIA = !args.includes('--no-media')
const outputArg = args.indexOf('--output')
const OUTPUT_BASE = outputArg !== -1
  ? args[outputArg + 1]
  : path.resolve(REPO_ROOT, '..', 'fnb-backups') // dossier hors git, à côté du repo

// ─── Chargement .env ───
dotenv.config({ path: ENV_PATH })

const MONGO_URI = process.env.MONGO_URI
const IMAGEKIT_PUBLIC_KEY = process.env.IMAGEKIT_PUBLIC_KEY
const IMAGEKIT_PRIVATE_KEY = process.env.IMAGEKIT_PRIVATE_KEY
const IMAGEKIT_URL_ENDPOINT = process.env.IMAGEKIT_URL_ENDPOINT

if (!MONGO_URI) {
  console.error('❌ MONGO_URI manquante dans le .env')
  process.exit(1)
}

// ─── Préparation ───
const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
const backupDir = path.join(OUTPUT_BASE, `backup-${timestamp}`)
const mongoDir = path.join(backupDir, 'mongodb')
const imagekitDir = path.join(backupDir, 'imagekit')
const mediaDir = path.join(imagekitDir, 'media')

for (const dir of [backupDir, mongoDir, imagekitDir]) {
  fs.mkdirSync(dir, { recursive: true })
}

console.log(`📦 Démarrage du backup vers : ${backupDir}`)
console.log(`   Date : ${new Date().toLocaleString('fr-FR')}`)

// ─── 1. Backup MongoDB ───
async function backupMongoDB() {
  console.log('\n🗄️  Backup MongoDB...')
  const client = new MongoClient(MONGO_URI)
  await client.connect()
  const db = client.db('festnbreizh')

  const collections = await db.listCollections().toArray()
  const summary = {}

  for (const col of collections) {
    const name = col.name
    const docs = await db.collection(name).find({}).toArray()
    const filePath = path.join(mongoDir, `${name}.json`)
    fs.writeFileSync(filePath, JSON.stringify(docs, null, 2))
    summary[name] = docs.length
    console.log(`   ✅ ${name}: ${docs.length} documents`)
  }

  // Sauvegarde du résumé
  fs.writeFileSync(
    path.join(mongoDir, '_summary.json'),
    JSON.stringify({ date: new Date().toISOString(), collections: summary }, null, 2),
  )

  await client.close()
  console.log('   ✔ MongoDB backup terminé')
  return summary
}

// ─── 2. Backup ImageKit (métadonnées) ───
async function backupImageKit() {
  console.log('\n🖼️  Backup ImageKit...')

  if (!IMAGEKIT_PRIVATE_KEY || !IMAGEKIT_PUBLIC_KEY) {
    console.log('   ⚠️  Clés ImageKit manquantes, backup des métadonnées ignoré')
    return
  }

  const imagekit = new ImageKit({
    publicKey: IMAGEKIT_PUBLIC_KEY,
    privateKey: IMAGEKIT_PRIVATE_KEY,
    urlEndpoint: IMAGEKIT_URL_ENDPOINT || 'https://ik.imagekit.io/tzek55xr2j',
  })

  // Liste tous les fichiers (avec pagination)
  const allFiles = []
  let skip = 0
  const limit = 1000
  while (true) {
    const files = await imagekit.listFiles({ skip, limit })
    if (!files || files.length === 0) break
    allFiles.push(...files)
    if (files.length < limit) break
    skip += limit
  }

  const metadata = allFiles.map((f) => ({
    fileId: f.fileId,
    name: f.name,
    url: f.url,
    thumbnailUrl: f.thumbnailUrl,
    filePath: f.filePath,
    type: f.type,
    size: f.size,
    width: f.width,
    height: f.height,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
    tags: f.tags,
  }))

  fs.writeFileSync(
    path.join(imagekitDir, 'files.json'),
    JSON.stringify(metadata, null, 2),
  )
  console.log(`   ✅ ${allFiles.length} fichiers ImageKit listés`)

  // ─── 3. Téléchargement optionnel des médias ───
  if (DOWNLOAD_MEDIA && allFiles.length > 0) {
    console.log('\n⬇️  Téléchargement des médias ImageKit...')
    fs.mkdirSync(mediaDir, { recursive: true })
    let downloaded = 0
    for (const file of allFiles) {
      if (file.type !== 'file') continue // ignore les dossiers
      const safeName = file.name.replace(/[^\w.\-]/g, '_')
      const dest = path.join(mediaDir, `${file.fileId}_${safeName}`)
      try {
        const response = await fetch(file.url)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const buffer = Buffer.from(await response.arrayBuffer())
        fs.writeFileSync(dest, buffer)
        downloaded++
        if (downloaded % 10 === 0) console.log(`   ... ${downloaded}/${allFiles.length}`)
      } catch (err) {
        console.log(`   ⚠️  Échec ${file.name}: ${err.message}`)
      }
    }
    console.log(`   ✅ ${downloaded} médias téléchargés`)
  }
}

// ─── 4. Copie du .env (masqué) ───
function backupEnv() {
  console.log('\n🔐 Backup du .env...')
  if (fs.existsSync(ENV_PATH)) {
    // On sauvegarde une version "template" sans les valeurs sensibles
    const content = fs.readFileSync(ENV_PATH, 'utf-8')
    const template = content
      .split('\n')
      .map((line) => {
        if (line.includes('=')) {
          const key = line.split('=')[0]
          return `${key}=<REDACTED>`
        }
        return line
      })
      .join('\n')
    fs.writeFileSync(path.join(backupDir, '.env.template'), template)
    console.log('   ✅ Template .env créé (valeurs masquées)')
  }
}

// ─── 5. Création de l'archive ───
function createArchive() {
  console.log('\n📁 Création de l\'archive tar.gz...')
  const archiveName = `festnbreizh-backup-${timestamp}.tar.gz`
  const archivePath = path.join(OUTPUT_BASE, archiveName)

  execSync(`tar -czf "${archivePath}" -C "${OUTPUT_BASE}" "backup-${timestamp}"`, {
    stdio: 'inherit',
  })

  // Nettoyage du dossier temporaire
  fs.rmSync(backupDir, { recursive: true, force: true })

  const size = fs.statSync(archivePath).size
  const sizeMB = (size / 1024 / 1024).toFixed(2)
  console.log(`   ✅ Archive créée : ${archivePath} (${sizeMB} Mo)`)
  return archivePath
}

// ─── Exécution principale ───
async function main() {
  try {
    await backupMongoDB()
    await backupImageKit()
    backupEnv()
    const archive = createArchive()
    console.log(`\n🎉 Backup terminé avec succès !\n   → ${archive}\n`)
  } catch (err) {
    console.error('\n❌ Erreur lors du backup :', err)
    process.exit(1)
  } finally {
    await mongoose.disconnect().catch(() => {})
  }
}

main()
