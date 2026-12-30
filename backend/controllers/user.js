import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import User from '../models/User.js'

export const signup = async (req, res) => {
  try {
    const { username, password } = req.body

    if (
      !username ||
      typeof username !== 'string' ||
      username.trim().length < 3 ||
      username.trim().length > 50
    ) {
      return res.status(400).json({
        error: "Nom d'utilisateur invalide (3 à 50 caractères requis).",
      })
    }

    if (
      !password ||
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128
    ) {
      return res.status(400).json({
        error: 'Mot de passe invalide (8 à 128 caractères requis).',
      })
    }

    const hash = await bcrypt.hash(password, 12)
    const user = new User({
      username: username.trim(),
      password: hash,
    })
    await user.save()
    res.status(201).json({ message: 'Utilisateur créé !' })
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ error: "Nom d'utilisateur déjà utilisé." })
    }
    console.error('Erreur signup :', error.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
}

export const login = async (req, res) => {
  try {
    const { username, password } = req.body

    if (!username || !password) {
      return res.status(400).json({ error: 'Identifiants requis.' })
    }

    const user = await User.findOne({ username: String(username).trim() })
    // Message générique pour éviter l'énumération d'utilisateurs
    if (!user) {
      return res.status(401).json({ error: 'Identifiants incorrects.' })
    }

    const valid = await bcrypt.compare(String(password), user.password)
    if (!valid) {
      return res.status(401).json({ error: 'Identifiants incorrects.' })
    }

    const TIMEOUT = 10000 // 10 secondes

    if (user.tokenActif) {
      const inactive = Date.now() - user.lastSeen > TIMEOUT
      if (!inactive) {
        return res.status(403).json({
          error: 'Utilisateur déjà connecté ailleurs.',
        })
      }
      user.tokenActif = null
    }

    const token = jwt.sign({ userId: user._id }, process.env.TOKEN_SECRET, {
      expiresIn: '24h',
    })

    user.tokenActif = token
    user.lastSeen = Date.now()

    await user.save()

    res.status(200).json({
      userId: user._id,
      token: token,
    })
  } catch (error) {
    console.error('Erreur login :', error.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
}

export const ping = async (req, res) => {
  try {
    if (!req.auth || !req.auth.userId) {
      return res.status(401).json({ error: 'Non authentifié' })
    }

    const user = await User.findById(req.auth.userId)

    if (!user) {
      return res.status(401).json({ error: 'Utilisateur non trouvé' })
    }

    user.lastSeen = Date.now()
    await user.save()

    res.status(200).json({ message: 'OK' })
  } catch (error) {
    console.error('Erreur ping :', error.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
}

export const logout = async (req, res) => {
  try {
    const user = await User.findById(req.auth.userId)
    if (!user) {
      return res.status(401).json({ error: 'Utilisateur non trouvé' })
    }

    user.tokenActif = null
    user.lastSeen = null
    await user.save()

    res.status(200).json({ message: 'Déconnexion réussie' })
  } catch (error) {
    console.error('Erreur logout :', error.message)
    res.status(500).json({ error: 'Erreur serveur' })
  }
}
