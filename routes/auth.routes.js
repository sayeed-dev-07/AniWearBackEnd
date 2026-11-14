import { Router } from 'express'
import { googleCallback, login, logout, refresh, register } from '../controllers/auth.controller.js'
import { registerSchema } from '../validators/user.schema.js'
import passport from 'passport'
import { validateRequest } from '../middlewares/validations.js'

export const authRouter = Router()

authRouter.get('/google',
    passport.authenticate('google', { scope: ['profile', 'email'] })
);
authRouter.get('/google/callback',
    passport.authenticate('google', { session: false, failureRedirect: '/login' }),
    googleCallback
);
authRouter.post('/login', login)
authRouter.post('/refresh', refresh)
authRouter.post('/logout', logout)
authRouter.post('/register', validateRequest(registerSchema), register)