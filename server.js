import './config/passport.js';
import express from 'express';
import cors from 'cors'
import { authRouter } from './routes/auth.routes.js';
import cookieParser from 'cookie-parser';
import { verifyAuth } from './middlewares/auth.js';
import passport from 'passport';
import { ProductRoutes } from './routes/products.routes.js';
import './config/cron.js'
import { AnnouncementRoutes } from './routes/announcement.routes.js';
import { WishlistRoutes } from './routes/wishlist.routes.js';
import { OrderRoutes } from './routes/order.routes.js';
import { ReviewRoutes } from './routes/review.routes.js';

const server = express()

server.use(cors({
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    credentials: true
}));


server.use(cookieParser());
server.use(express.json());
server.use(passport.initialize());

server.use(express.urlencoded({ extended: true }));

server.get('/', (req, res) => {
    res.send('HEllo')
})
server.use('/auth', authRouter)
server.use('/api/products', ProductRoutes)
server.use('/api/reviews', ReviewRoutes);
server.use('/api/orders', OrderRoutes)
server.use('/api/wishlist', WishlistRoutes)
server.use('/api/announcements', AnnouncementRoutes)

server.get('/getme', verifyAuth, (req, res) => {
    res.json({
        message: 'Success',
        user: req.user
    })
})

server.use((req, res) => {
    return res.status(404).json({
        success: false,
        message: 'This route does not exist'
    });
});

server.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ success: false, message: 'Internal Server Error' });
});

const PORT = process.env.PORT || 5000

if (!process.env.VERCEL) {
    server.listen(PORT, () => {
        console.log(`Server Running on Port ${PORT}`);
        console.log(`Background cron jobs initialized.`);
    });
}

export default server;