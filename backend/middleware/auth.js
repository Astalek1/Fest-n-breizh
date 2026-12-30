import jwt from 'jsonwebtoken'

export default (req, res, next) => {
  try {
    const header = req.headers.authorization
    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Token manquant ou mal formé' })
    }

    const token = header.split(' ')[1]
    const decodedToken = jwt.verify(token, process.env.TOKEN_SECRET)

    if (!decodedToken.userId) {
      return res.status(401).json({ error: 'Token invalide' })
    }

    req.auth = { userId: decodedToken.userId }
    next()
  } catch {
    res.status(401).json({ error: 'Token invalide ou expiré' })
  }
}
