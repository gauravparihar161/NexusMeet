import { Router } from "express";
import { addToHistory, getUserHistory, login, logout, register } from "../controllers/user.controller.js";
import { createRateLimiter } from "../middleware/rateLimit.js";

const router = Router();
const authLimiter = createRateLimiter({ windowMs: 60_000, max: 20, message: "Too many auth attempts. Please wait a minute and try again." });

router.route("/login").post(authLimiter, login);
router.route("/register").post(authLimiter, register);
router.route("/logout").post(logout);
router.route("/add_to_activity").post(addToHistory);
router.route("/get_all_activity").get(getUserHistory);

export default router;
