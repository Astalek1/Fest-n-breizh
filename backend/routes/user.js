import express from 'express'
import rateLimit from 'express-rate-limit'
import * as userCtrl from '../controllers/user.js'
import auth from '../middleware/auth.js'
import { ping } from '../controllers/user.js'

const router = express.Router()

// Rate limiting anti brute-force sur les routes d'authentification
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 tentatives max par IP
  message: { error: 'Trop de tentatives. Réessayez plus tard.' },
  standardHeaders: true,
  legacyHeaders: false,
})

router.post('/signup', authLimiter, userCtrl.signup)
router.post('/login', authLimiter, userCtrl.login)
router.post('/logout', auth, userCtrl.logout)
router.post('/ping', auth, ping)

export default router
