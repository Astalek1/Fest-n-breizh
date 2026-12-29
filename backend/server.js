import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import connectDB from './config/db.js'
import dns from 'node:dns'
import helmet from 'helmet'

dns.setServers(['1.1.1.1', '8.8.8.8'])

// import des routes
import userRoutes from './routes/user.js'
import editionsRoutes from './routes/editions.js'
import artistsRoutes from './routes/artists.js'
import guestsRoutes from './routes/guests.js'
import announcementsRoutes from './routes/announcements.js'
import galleryRoutes from './routes/gallery.js'
import videosRoutes from './routes/videos.js'
import partnersRoutes from './routes/partners.js'
import linksRoutes from './routes/links.js'
import contactRoutes from './routes/contact.js'
import filesRoutes from './routes/files.js'
import visitRoutes from './routes/visitRoutes.js'

dotenv.config()

const app = express()
app.use(helmet())
app.use(express.json({ limit: '1mb' }))

// Derrière un proxy (Dokku/nginx), nécessaire pour que les rate limiters
// identifient correctement chaque client
app.set('trust proxy', 1)

// Middlewares
const allowedOrigins = ['http://localhost:5173', process.env.CORS_ORIGIN].filter(
  Boolean,
)

app.use(
  cors({
    origin(origin, callback) {
      // Rejeter les requêtes sans origin en production (curl, scripts, etc.)
      if (!origin) {
        return callback(
          process.env.NODE_ENV === 'production'
            ? new Error('Not allowed by CORS')
            : null,
          process.env.NODE_ENV !== 'production',
        )
      }

      if (allowedOrigins.includes(origin)) {
        return callback(null, true)
      }

      callback(new Error('Not allowed by CORS'))
    },
  }),
)

// Brancher les routes
app.use('/api/auth', userRoutes)
app.use('/api/editions', editionsRoutes)
app.use('/api/artists', artistsRoutes)
app.use('/api/guests', guestsRoutes)
app.use('/api/announcements', announcementsRoutes)
app.use('/api/gallery', galleryRoutes)
app.use('/api/videos', videosRoutes)
app.use('/api/partners', partnersRoutes)
app.use('/api/links', linksRoutes)
app.use('/api/contact', contactRoutes)
app.use('/api/files', filesRoutes)
app.use('/api/visits', visitRoutes)

// Route test (healthcheck)
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'festn-breizh-api' })
})

//route test API
app.get('/test', (req, res) => {
  res.json({ message: "API Fest'n Breizh active " })
})

// Middleware 404 : route non trouvée
app.use((req, res, next) => {
  res.status(404).json({ error: 'Route non trouvée (404)' })
})

// Middleware global de gestion des erreurs
app.use((err, req, res, next) => {
  console.error('Erreur serveur :', err.message)
  // Ne jamais exposer les détails internes au client
  const status = err.status || err.statusCode || 500
  res.status(status).json({ error: 'Erreur serveur' })
})

connectDB()

// Démarrage serveur
const PORT = process.env.PORT || 5000
const HOST = process.env.HOST || '0.0.0.0'
app.listen(PORT, HOST, () => {
  console.log(`API running on ${HOST}:${PORT}`)
})
