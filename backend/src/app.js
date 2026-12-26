import express from "express";
import { createServer } from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import mongoose from "mongoose";
import { connectToSocket } from "./controllers/socketManager.js";

import cors from "cors";
import userRoutes from "./routes/users.routes.js";
import meetingRoutes from "./routes/meetings.routes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, "..", ".env");
if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
}

const app = express();
const server = createServer(app);
connectToSocket(server);

const port = Number(process.env.PORT) || 8000;
const corsOrigin = process.env.CORS_ORIGIN || "*";
const corsOptions = {
    origin: corsOrigin === "*" ? "*" : corsOrigin.split(",").map((s) => s.trim()).filter(Boolean),
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"]
};

app.set("port", port);
app.disable("x-powered-by");

// Lightweight security headers (zero extra dependencies)
app.use((_, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
});

app.use(cors(corsOptions));
app.use(express.json({ limit: "8mb" }));
app.use(express.urlencoded({ limit: "8mb", extended: true }));

// Health check for hosting platforms & monitoring
app.get("/api/v1/health", (_, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    const aiConfigured = Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "your_gemini_api_key_here"
    );
    res.status(dbReady ? 200 : 503).json({
        status: dbReady ? "ok" : "degraded",
        database: dbReady ? "connected" : "disconnected",
        aiConfigured,
        uptimeSeconds: Math.round(process.uptime())
    });
});

app.use("/api/v1/users", userRoutes);
app.use("/api/v1/meetings", meetingRoutes);

// 404 handler for unknown API routes
app.use("/api", (_, res) => {
    res.status(404).json({ message: "API endpoint not found." });
});

// Serve built React frontend in unified single-service deployments (Railway / Fly.io / Docker)
const frontendBuildPath = path.resolve(__dirname, "..", "..", "frontend", "build");
if (fs.existsSync(path.join(frontendBuildPath, "index.html"))) {
    app.use(express.static(frontendBuildPath));
    app.get("*", (_, res) => {
        res.sendFile(path.join(frontendBuildPath, "index.html"));
    });
}

// Global error handler (handles oversized payloads & unexpected errors cleanly)
app.use((err, _, res, __) => {
    if (err?.type === "entity.too.large") {
        return res.status(413).json({ message: "Request payload is too large." });
    }
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
        return res.status(400).json({ message: "Invalid JSON payload." });
    }
    console.error("Unhandled server error:", err?.message || err);
    return res.status(500).json({ message: "Internal server error." });
});

const shutdown = async (signal) => {
    console.log(`\nReceived ${signal}. Closing NexusMeet server gracefully...`);
    server.close(async () => {
        try {
            await mongoose.connection.close();
        } catch {
            // Ignore close errors during shutdown
        }
        process.exit(0);
    });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

const start = async () => {
    const mongoUri = process.env.MONGODB_URI;
    if (!mongoUri) {
        console.error("ERROR: MONGODB_URI is not set. Add it to backend/.env and restart.");
        process.exit(1);
    }

    try {
        const connectionDb = await mongoose.connect(mongoUri);
        console.log(`MONGO Connected DB Host: ${connectionDb.connection.host}`);
        server.listen(port, "0.0.0.0", () => {
            console.log(`NexusMeet server listening on port ${port}`);
        });
    } catch (err) {
        console.error("Failed to start NexusMeet server:", err?.message || err);
        process.exit(1);
    }
};

start();
