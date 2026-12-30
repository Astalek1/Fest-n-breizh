import express from 'express'
import rateLimit from 'express-rate-limit'
import { getVisits, addVisit } from '../controllers/visitController.js'

const router = express.Router()

// Limite anti-spam : max 1 visite enregistrée par IP toutes les 60 secondes
const visitLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 1,
  message: { error: 'Trop de requêtes.' },
  standardHeaders: true,
  legacyHeaders: false,
})

// Récupérer le nombre de visites
router.get('/', getVisits)

// Ajouter une visite
router.post('/', visitLimiter, addVisit)

export default router
