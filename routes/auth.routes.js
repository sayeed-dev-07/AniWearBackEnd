import { Router } from 'express';
import passport from 'passport';
import { googleCallback, login, logout, refresh, register } from '../controllers/auth.controller.js';
import { validateRequest } from '../middlewares/validations.js';
import { loginSchema, registerSchema } from '../validators/schema.js';

export const authRouter = Router();

authRouter.get(
    '/google',
    passport.authenticate('google', { scope: ['profile', 'email'] })
);
authRouter.get(
    '/google/callback',
    passport.authenticate('google', { session: false, failureRedirect: '/login' }),
    googleCallback
);

authRouter.post('/login', validateRequest(loginSchema), login);
authRouter.post('/refresh', refresh);
authRouter.post('/logout', logout);
authRouter.post('/register', validateRequest(registerSchema), register);