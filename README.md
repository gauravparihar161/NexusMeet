# NexusMeet

An AI-powered video conferencing and meeting workspace built with React, Material UI, Node.js/Express, MongoDB, Socket.IO, WebRTC, and Google Gemini.

## Key Features
- **HD Video Calls & Screen Sharing** — WebRTC peer-to-peer calls with Socket.IO signaling, chat, and normalized room IDs.
- **Live Speech Captions & Real-Time Translation** — Browser Web Speech API transcription synced live across participants, with inline translation powered by fast Gemini Lite models.
- **One-Click AI Meeting Summarizer** — Structured summaries (`General`, `Standup`, `Lecture`, `Client Call`, `Interview` modes) with decisions, action items, owners, deadlines, sentiment, follow-up drafts, and `.md` export.
- **Catch Me Up & Ask the Meeting** — Fast briefings for late joiners and Q&A over the active call transcript.
- **Replay Timeline** — Click any key moment inside a summary to jump straight to that transcript line.
- **Talk-Time & Participation Balance** — Real-time speaking share calculated from the transcript.
- **Smart Agenda Tracker** — Room-synced agenda checklist with AI progress checking and off-topic warnings.
- **Collaborative Whiteboard + AI Diagram Notes** — Real-time synced drawing canvas with PNG export and Gemini Vision notes attached to the meeting summary.
- **Workspace (`/history`)** — Saved summaries, interactive cross-meeting **Action Board**, and **NexusMeet Brain** (cross-meeting Q&A with citations).

## Production & Security Features
- Environment-driven configuration (`backend/.env` & `frontend/.env.example`) — no hardcoded DB or API keys in source code.
- Multi-model Gemini fallback chain with `AbortController` timeouts (`20s` standard / `8s` translation).
- Rate limiting on auth and AI endpoints, security headers, global error handling, graceful shutdown, and empty-room memory TTL cleanup in Socket.IO.
- Health check endpoint: `GET /api/v1/health`.
- React `ErrorBoundary`, protected routes (`withAuth`), controlled form validation, and logout token revocation.

## Local Setup

### 1. Backend
```bash
cd backend
cp .env.example .env
# Fill in MONGODB_URI and GEMINI_API_KEY in backend/.env
npm install
npm run dev
```

### 2. Frontend
```bash
cd frontend
cp .env.example .env
# REACT_APP_API_URL=http://localhost:8000
npm install
npm start
```

### 3. Verify
```bash
# Backend syntax checks
cd backend
npm run check

# Frontend production build
cd ../frontend
npm run build
```

## One-Service Deployment (Recommended — No CORS Issues)
This repo includes a multi-stage [`Dockerfile`](./Dockerfile) that builds the React frontend and serves it directly from the Express + Socket.IO backend on a **single URL** (with `fly.toml` and `railway.json` preconfigured).

### Option A: Railway (no credit card required to start)
1. Open https://railway.com/new → **Deploy from GitHub repo** → `gauravparihar161/NexusMeet` (`main`).
2. Railway auto-detects `Dockerfile` and `railway.json`.
3. Under **Variables**, add:
   - `MONGODB_URI` = your MongoDB Atlas URI
   - `GEMINI_API_KEY` = your Gemini API key
   - `GEMINI_MODEL` = `gemini-3.5-flash-lite`
4. Under **Settings → Networking**, click **Generate Domain**.
5. Verify `https://<your-domain>/api/v1/health` returns `{"status":"ok","database":"connected","aiConfigured":true}`.

### Option B: Fly.io (persistent WebSockets, Mumbai `bom` region)
```bash
# Install flyctl once (PowerShell)
pwsh -Command "iwr https://fly.io/install.ps1 -useb | iex"

fly auth login
fly launch --copy-config --no-deploy
fly secrets set MONGODB_URI="your_mongodb_uri" GEMINI_API_KEY="your_gemini_key"
fly deploy
```

### Split Deployment Checklist (optional)
1. **Rotate credentials** (`MONGODB_URI` password and `GEMINI_API_KEY`) before going live.
2. **Backend:** Set `MONGODB_URI`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `PORT`, and `CORS_ORIGIN=https://your-frontend-domain.com`. Start command: `npm start`.
3. **Frontend:** Set `REACT_APP_API_URL=https://your-backend-domain.com`. Build command: `npm run build`, output directory: `build`.
4. **HTTPS required:** Modern browsers require HTTPS in production for camera, mic, screen share, and live speech recognition.

## Architecture Notes
- Active room chat, transcripts, agendas, and whiteboard strokes are stored in-memory with a 10-minute post-disconnect TTL; saved summaries, transcripts, talk-time, agenda, whiteboard snapshots, and action items persist in MongoDB.
- Peer-to-peer mesh WebRTC works smoothly for small groups (~2–6 participants). For larger rooms, swap signaling/media to an SFU such as LiveKit or mediasoup.
