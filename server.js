import "./config/passport.js";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import passport from "passport";
import { authRouter } from "./routes/auth.routes.js";
import { verifyAuth } from "./middlewares/auth.js";
import { ProductRoutes } from "./routes/products.routes.js";
import { AnnouncementRoutes } from "./routes/announcement.routes.js";
import { WishlistRoutes } from "./routes/wishlist.routes.js";
import { OrderRoutes } from "./routes/order.routes.js";
import { ReviewRoutes } from "./routes/review.routes.js";

const server = express();

server.set("trust proxy", 1);

const allowedOrigins = [
    "http://localhost:3000",
    process.env.CLIENT_URL,
]
    .filter(Boolean)
    .map((origin) => origin.replace(/\/$/, ""));

server.use(
    cors({
        origin: (origin, callback) => {
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }
            return callback(new Error(`CORS blocked for origin: ${origin}`));
        },
        credentials: true,
    })
);

server.use(cookieParser());
server.use(express.json());
server.use(express.urlencoded({ extended: true }));
server.use(passport.initialize());

server.get("/", (req, res) => {
    res.json({ success: true, message: "AniWear API is running" });
});

server.use("/auth", authRouter);
server.use("/api/products", ProductRoutes);
server.use("/api/reviews", ReviewRoutes);
server.use("/api/orders", OrderRoutes);
server.use("/api/wishlist", WishlistRoutes);
server.use("/api/announcements", AnnouncementRoutes);

server.get("/getme", verifyAuth, (req, res) => {
    res.json({
        message: "Success",
        user: req.user,
    });
});

server.use((req, res) => {
    return res.status(404).json({
        success: false,
        message: "This route does not exist",
    });
});

server.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ success: false, message: "Internal Server Error" });
});

const PORT = process.env.PORT || 5000;

if (!process.env.VERCEL) {
    import("./config/cron.js");
    server.listen(PORT, () => {
        console.log(`Server Running on Port ${PORT}`);
        console.log(`Background cron jobs initialized.`);
    });
}

export default server;