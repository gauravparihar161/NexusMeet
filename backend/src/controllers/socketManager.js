import { Server } from "socket.io";

let connections = {};
let messages = {};
let transcripts = {};
let agendas = {};
let whiteboardStrokes = {};
let timeOnline = {};
const cleanupTimers = {};

const EMPTY_ROOM_TTL_MS = 10 * 60 * 1000; // Keep room state 10m for quick reconnects, then free memory

const findSocketRoom = (socketId) => {
    for (const [roomKey, roomValue] of Object.entries(connections)) {
        if (roomValue.includes(socketId)) {
            return roomKey;
        }
    }
    return null;
};

const getAllowedOrigins = () => {
    const raw = process.env.CORS_ORIGIN || "*";
    if (raw === "*") return "*";
    return raw.split(",").map((s) => s.trim()).filter(Boolean);
};

export const connectToSocket = (server) => {
    const io = new Server(server, {
        cors: {
            origin: getAllowedOrigins(),
            methods: ["GET", "POST"],
            allowedHeaders: ["*"],
            credentials: true
        }
    });

    io.on("connection", (socket) => {
        socket.on("join-call", (rawPath) => {
            const path = String(rawPath || "").trim().slice(0, 120);
            if (!path) return;

            if (cleanupTimers[path]) {
                clearTimeout(cleanupTimers[path]);
                delete cleanupTimers[path];
            }

            if (connections[path] === undefined) {
                connections[path] = [];
            }
            if (!connections[path].includes(socket.id)) {
                connections[path].push(socket.id);
            }

            timeOnline[socket.id] = new Date();

            for (let a = 0; a < connections[path].length; a++) {
                io.to(connections[path][a]).emit("user-joined", socket.id, connections[path]);
            }

            if (messages[path] !== undefined) {
                for (let a = 0; a < messages[path].length; ++a) {
                    io.to(socket.id).emit(
                        "chat-message",
                        messages[path][a].data,
                        messages[path][a].sender,
                        messages[path][a]["socket-id-sender"]
                    );
                }
            }

            if (transcripts[path] !== undefined) {
                socket.emit("transcript-history", transcripts[path]);
            }

            if (agendas[path] !== undefined) {
                socket.emit("agenda-updated", agendas[path]);
            }

            if (whiteboardStrokes[path] !== undefined) {
                socket.emit("whiteboard-history", whiteboardStrokes[path]);
            }
        });

        socket.on("signal", (toId, message) => {
            if (!toId || !message) return;
            io.to(toId).emit("signal", socket.id, message);
        });

        socket.on("chat-message", (data, sender) => {
            const matchingRoom = findSocketRoom(socket.id);
            const cleanData = String(data || "").trim().slice(0, 2000);
            if (!matchingRoom || !cleanData) return;

            if (messages[matchingRoom] === undefined) {
                messages[matchingRoom] = [];
            }

            const cleanSender = String(sender || "Participant").trim().slice(0, 80);
            messages[matchingRoom].push({
                sender: cleanSender,
                data: cleanData,
                "socket-id-sender": socket.id,
                timestamp: new Date().toISOString()
            });

            if (messages[matchingRoom].length > 500) {
                messages[matchingRoom] = messages[matchingRoom].slice(-500);
            }

            connections[matchingRoom].forEach((elem) => {
                io.to(elem).emit("chat-message", cleanData, cleanSender, socket.id);
            });
        });

        socket.on("transcript-entry", (entry) => {
            const matchingRoom = findSocketRoom(socket.id);
            if (!matchingRoom || !entry || !entry.text || !String(entry.text).trim()) {
                return;
            }

            if (transcripts[matchingRoom] === undefined) {
                transcripts[matchingRoom] = [];
            }

            const sanitizedEntry = {
                speaker: String(entry.speaker || "Participant").trim().slice(0, 80),
                text: String(entry.text).trim().slice(0, 2000),
                timestamp: entry.timestamp || new Date().toISOString(),
                source: entry.source === "manual" ? "manual" : "speech",
                socketId: socket.id
            };

            transcripts[matchingRoom].push(sanitizedEntry);

            if (transcripts[matchingRoom].length > 1000) {
                transcripts[matchingRoom] = transcripts[matchingRoom].slice(-1000);
            }

            connections[matchingRoom].forEach((elem) => {
                io.to(elem).emit("transcript-entry", sanitizedEntry);
            });
        });

        socket.on("agenda-update", (items) => {
            const matchingRoom = findSocketRoom(socket.id);
            if (!matchingRoom || !Array.isArray(items)) return;

            const sanitized = items
                .slice(0, 50)
                .map((item, idx) => ({
                    id: String(item?.id || `ag-${idx}`),
                    text: String(item?.text || "").trim().slice(0, 300),
                    completed: Boolean(item?.completed),
                    note: String(item?.note || "").trim().slice(0, 240)
                }))
                .filter((item) => item.text);

            agendas[matchingRoom] = sanitized;
            connections[matchingRoom].forEach((elem) => {
                io.to(elem).emit("agenda-updated", sanitized);
            });
        });

        socket.on("whiteboard-draw", (stroke) => {
            const matchingRoom = findSocketRoom(socket.id);
            if (!matchingRoom || !stroke) return;

            const sanitized = {
                x0: Number(stroke.x0),
                y0: Number(stroke.y0),
                x1: Number(stroke.x1),
                y1: Number(stroke.y1),
                color: String(stroke.color || "#1e293b").slice(0, 20),
                size: Math.min(Math.max(Number(stroke.size) || 3, 1), 30),
                eraser: Boolean(stroke.eraser)
            };

            if ([sanitized.x0, sanitized.y0, sanitized.x1, sanitized.y1].some((n) => !Number.isFinite(n))) {
                return;
            }

            if (whiteboardStrokes[matchingRoom] === undefined) {
                whiteboardStrokes[matchingRoom] = [];
            }

            whiteboardStrokes[matchingRoom].push(sanitized);
            if (whiteboardStrokes[matchingRoom].length > 4000) {
                whiteboardStrokes[matchingRoom] = whiteboardStrokes[matchingRoom].slice(-4000);
            }

            connections[matchingRoom].forEach((elem) => {
                if (elem !== socket.id) {
                    io.to(elem).emit("whiteboard-draw", sanitized);
                }
            });
        });

        socket.on("whiteboard-clear", () => {
            const matchingRoom = findSocketRoom(socket.id);
            if (!matchingRoom) return;

            whiteboardStrokes[matchingRoom] = [];
            connections[matchingRoom].forEach((elem) => {
                if (elem !== socket.id) {
                    io.to(elem).emit("whiteboard-clear");
                }
            });
        });

        socket.on("meeting-summary-shared", (summary) => {
            const matchingRoom = findSocketRoom(socket.id);
            if (!matchingRoom || !summary) return;
            connections[matchingRoom].forEach((elem) => {
                if (elem !== socket.id) {
                    io.to(elem).emit("meeting-summary-shared", summary);
                }
            });
        });

        socket.on("disconnect", () => {
            delete timeOnline[socket.id];

            for (const [roomKey, roomSockets] of Object.entries(connections)) {
                const index = roomSockets.indexOf(socket.id);
                if (index === -1) continue;

                roomSockets.splice(index, 1);

                for (let i = 0; i < roomSockets.length; i++) {
                    io.to(roomSockets[i]).emit("user-left", socket.id);
                }

                if (roomSockets.length === 0) {
                    delete connections[roomKey];
                    // Schedule memory cleanup if nobody rejoins within TTL
                    cleanupTimers[roomKey] = setTimeout(() => {
                        delete messages[roomKey];
                        delete transcripts[roomKey];
                        delete agendas[roomKey];
                        delete whiteboardStrokes[roomKey];
                        delete cleanupTimers[roomKey];
                    }, EMPTY_ROOM_TTL_MS);
                    if (cleanupTimers[roomKey].unref) cleanupTimers[roomKey].unref();
                }
            }
        });
    });

    return io;
};
