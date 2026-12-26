// Simple zero-dependency in-memory rate limiter for auth & AI endpoints
export const createRateLimiter = ({ windowMs = 60_000, max = 30, message = "Too many requests. Please slow down and try again." } = {}) => {
    const hits = new Map();

    // Periodically prune stale entries so memory stays bounded
    const cleanupTimer = setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of hits.entries()) {
            if (now > entry.resetAt) hits.delete(key);
        }
    }, Math.max(windowMs, 30_000));
    if (cleanupTimer.unref) cleanupTimer.unref();

    return (req, res, next) => {
        const key = req.ip || req.headers["x-forwarded-for"] || "unknown";
        const now = Date.now();
        let entry = hits.get(key);

        if (!entry || now > entry.resetAt) {
            entry = { count: 0, resetAt: now + windowMs };
            hits.set(key, entry);
        }

        entry.count += 1;
        res.setHeader("X-RateLimit-Limit", String(max));
        res.setHeader("X-RateLimit-Remaining", String(Math.max(0, max - entry.count)));

        if (entry.count > max) {
            return res.status(429).json({ message });
        }

        next();
    };
};
