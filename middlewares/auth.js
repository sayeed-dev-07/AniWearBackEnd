import jwt from 'jsonwebtoken';

import { jwtSecret } from '../config/config.js';
import { prisma } from '../lib/prisma.js';

const verifyAuth = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            message: 'Authentication token required',
        });
    }
    
    const token = authHeader.split(' ')[1];
    try {
        const { userId } = jwt.verify(token, jwtSecret);
        const user = await prisma.user.findUnique({
            where: {
                id: userId,
            },
            select: {
                id: true,
                email: true,
                username: true,
            },
        });

        if (!user) {
            return res.status(401).json({
                message: 'User no longer exists. Please log in again.',
            });
        }

        req.user = user;
        next();
    } catch (err) {
        if (err.name === 'TokenExpiredError') {
            return res.status(401).json({ message: 'Token has expired' });
        }
        return res.status(403).json({ message: 'Invalid token' });
    }
};

export { verifyAuth }