import httpStatus from "http-status";
import crypto from "node:crypto";
import { Meeting } from "../models/meeting.model.js";
import { User } from "../models/user.model.js";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.8-flash",
    "gemini-flash-latest"
];
const FAST_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3.1-flash-lite",
    "gemini-flash-latest"
];

const MODE_CONFIGS = {
    general: {
        label: "General Meeting",
        instruction: "Use a clear, balanced meeting summary covering overview, key points, decisions, and action items.",
        sections: []
    },
    standup: {
        label: "Daily Standup",
        instruction: "Structure modeSections with headings: 'Completed / Yesterday', 'Working On / Today', and 'Blockers & Risks'.",
        sections: ["Completed / Yesterday", "Working On / Today", "Blockers & Risks"]
    },
    lecture: {
        label: "Lecture / Study Notes",
        instruction: "Structure modeSections with headings: 'Core Concepts', 'Examples & Formulas', and 'Key Takeaways / Review Questions'.",
        sections: ["Core Concepts", "Examples & Formulas", "Key Takeaways / Review Questions"]
    },
    client: {
        label: "Client Call",
        instruction: "Structure modeSections with headings: 'Client Goals & Pain Points', 'Requirements / Objections', and 'Agreed Next Steps'.",
        sections: ["Client Goals & Pain Points", "Requirements / Objections", "Agreed Next Steps"]
    },
    interview: {
        label: "Interview Scorecard",
        instruction: "Structure modeSections with headings: 'Strengths & Signals', 'Concerns / Gaps to Probe', and 'Overall Recommendation'.",
        sections: ["Strengths & Signals", "Concerns / Gaps to Probe", "Overall Recommendation"]
    }
};

const SUMMARY_RESPONSE_SCHEMA = {
    type: "OBJECT",
    properties: {
        overview: {
            type: "STRING",
            description: "Concise 2-4 sentence summary of the meeting."
        },
        keyPoints: {
            type: "ARRAY",
            items: { type: "STRING" },
            description: "Bullet-ready key discussion points."
        },
        decisions: {
            type: "ARRAY",
            items: { type: "STRING" },
            description: "Concrete decisions reached during the meeting."
        },
        actionItems: {
            type: "ARRAY",
            items: {
                type: "OBJECT",
                properties: {
                    task: { type: "STRING" },
                    owner: { type: "STRING" },
                    deadline: { type: "STRING" }
                },
                required: ["task", "owner", "deadline"]
            },
            description: "Specific follow-up tasks with owner and deadline (use 'Unassigned' or 'Not specified' if unknown)."
        },
        modeSections: {
            type: "ARRAY",
            items: {
                type: "OBJECT",
                properties: {
                    heading: { type: "STRING" },
                    items: { type: "ARRAY", items: { type: "STRING" } }
                },
                required: ["heading", "items"]
            },
            description: "Structured sections specific to the selected meeting mode. Return empty array for general mode."
        },
        timeline: {
            type: "ARRAY",
            items: {
                type: "OBJECT",
                properties: {
                    label: { type: "STRING", description: "Short moment headline (4-8 words)." },
                    entryIndex: { type: "INTEGER", description: "Exact #index from the conversation log where this moment occurs." },
                    timestamp: { type: "STRING", description: "Timestamp string shown for that entry, e.g. 11:42:10." },
                    quote: { type: "STRING", description: "Short excerpt (under 14 words) from that entry." }
                },
                required: ["label", "entryIndex", "timestamp", "quote"]
            },
            description: "3-6 clickable key moments ordered chronologically for replay timeline navigation."
        },
        topics: {
            type: "ARRAY",
            items: { type: "STRING" },
            description: "3-6 short topic tags covered in the meeting."
        },
        followUpMessage: {
            type: "STRING",
            description: "A short, ready-to-send post-meeting recap message suitable for email or Slack."
        },
        sentiment: {
            type: "STRING",
            description: "One or two word overall tone of the meeting, e.g. Constructive, Collaborative, Focused, Tense, Neutral."
        }
    },
    required: ["overview", "keyPoints", "decisions", "actionItems", "modeSections", "timeline", "topics", "followUpMessage", "sentiment"]
};

const AGENDA_RESPONSE_SCHEMA = {
    type: "OBJECT",
    properties: {
        items: {
            type: "ARRAY",
            items: {
                type: "OBJECT",
                properties: {
                    id: { type: "STRING" },
                    completed: { type: "BOOLEAN" },
                    note: { type: "STRING", description: "Very brief status note (max 10 words)." }
                },
                required: ["id", "completed", "note"]
            }
        },
        currentFocus: {
            type: "STRING",
            description: "Short phrase describing what the conversation is currently focused on."
        },
        offTopicWarning: {
            type: "STRING",
            description: "Empty string if on-track, otherwise a polite 1-sentence heads-up about drifting off-agenda."
        }
    },
    required: ["items", "currentFocus", "offTopicWarning"]
};

const WHITEBOARD_RESPONSE_SCHEMA = {
    type: "OBJECT",
    properties: {
        title: { type: "STRING" },
        notes: { type: "STRING", description: "Clean concise markdown notes explaining the diagram, labels, arrows, or sketches." }
    },
    required: ["title", "notes"]
};

const normalizeTranscriptEntries = (transcript = [], messages = []) => {
    const entries = [];

    if (Array.isArray(transcript)) {
        for (const item of transcript) {
            if (!item || !item.text || !String(item.text).trim()) continue;
            entries.push({
                speaker: String(item.speaker || "Participant").trim(),
                text: String(item.text).trim(),
                timestamp: item.timestamp ? new Date(item.timestamp) : new Date(),
                source: ["speech", "chat", "manual"].includes(item.source) ? item.source : "speech"
            });
        }
    }

    if (Array.isArray(messages)) {
        for (const msg of messages) {
            const text = msg?.data ?? msg?.text;
            if (!text || !String(text).trim()) continue;
            entries.push({
                speaker: String(msg.sender || "Participant").trim(),
                text: String(text).trim(),
                timestamp: msg.timestamp ? new Date(msg.timestamp) : new Date(),
                source: "chat"
            });
        }
    }

    entries.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    return entries;
};

const formatConversationLog = (entries, includeIndex = false) => {
    return entries
        .map((entry, idx) => {
            const time = Number.isNaN(entry.timestamp.getTime())
                ? ""
                : entry.timestamp.toISOString().slice(11, 19);
            const tag = entry.source === "chat" ? "[CHAT] " : entry.source === "manual" ? "[NOTE] " : "";
            const prefix = includeIndex ? `#${idx} ` : "";
            return `${prefix}[${time}] ${tag}${entry.speaker}: ${entry.text}`;
        })
        .join("\n");
};

const computeTalkTime = (entries) => {
    const speechEntries = entries.filter((e) => e.source !== "chat");
    const sourceSet = speechEntries.length > 0 ? speechEntries : entries;
    const stats = new Map();

    for (const entry of sourceSet) {
        const speaker = entry.speaker || "Participant";
        const words = entry.text.trim().split(/\s+/).filter(Boolean).length;
        const current = stats.get(speaker) || { speaker, wordCount: 0, entryCount: 0 };
        current.wordCount += words;
        current.entryCount += 1;
        stats.set(speaker, current);
    }

    const totalWords = Array.from(stats.values()).reduce((sum, s) => sum + s.wordCount, 0) || 1;

    return Array.from(stats.values())
        .map((s) => ({
            speaker: s.speaker,
            wordCount: s.wordCount,
            entryCount: s.entryCount,
            estimatedSeconds: Math.max(2, Math.round(s.wordCount / 2.3)),
            percentage: Math.round((s.wordCount / totalWords) * 100)
        }))
        .sort((a, b) => b.wordCount - a.wordCount);
};

const callGemini = async ({ prompt, parts, jsonSchema, temperature = 0.3, preferFast = false, timeoutMs = 12000 }) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "your_gemini_api_key_here") {
        const error = new Error(
            "GEMINI_API_KEY is not configured. Add it to backend/.env and restart the backend server."
        );
        error.statusCode = httpStatus.SERVICE_UNAVAILABLE;
        throw error;
    }

    const primaryModel = process.env.GEMINI_MODEL || DEFAULT_MODEL;
    const baseList = preferFast ? FAST_MODELS : [primaryModel, ...FALLBACK_MODELS];
    const candidateModels = [...new Set(baseList)];

    const generationConfig = { temperature };
    if (jsonSchema) {
        generationConfig.responseMimeType = "application/json";
        generationConfig.responseSchema = jsonSchema;
    }

    const requestParts = parts || [{ text: prompt }];
    let lastError = null;

    for (const model of candidateModels) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const response = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: controller.signal,
                body: JSON.stringify({
                    contents: [{ role: "user", parts: requestParts }],
                    generationConfig
                })
            });

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                const apiMessage = data?.error?.message || `Gemini API request failed with status ${response.status}`;
                const error = new Error(apiMessage);
                error.statusCode = response.status >= 400 && response.status < 600 ? response.status : 502;
                lastError = error;

                if ([404, 429, 500, 503].includes(response.status)) {
                    continue;
                }
                throw error;
            }

            const text = data?.candidates?.[0]?.content?.parts
                ?.map((part) => part.text || "")
                .join("")
                .trim();

            if (!text) {
                lastError = new Error("Gemini returned an empty response.");
                lastError.statusCode = 502;
                continue;
            }

            return { text, model };
        } catch (err) {
            if (err?.name === "AbortError") {
                lastError = new Error(`Gemini model ${model} timed out after ${Math.round(timeoutMs / 1000)}s.`);
                lastError.statusCode = 504;
                continue;
            }
            if (err?.statusCode && ![404, 429, 500, 503].includes(err.statusCode)) {
                throw err;
            }
            lastError = err;
        } finally {
            clearTimeout(timer);
        }
    }

    throw lastError || new Error("All Gemini models are temporarily unavailable. Please try again.");
};

const findOrCreateMeeting = async ({ user, meetingCode, title }) => {
    let meeting = await Meeting.findOne({
        user_id: user.username,
        meetingCode
    }).sort({ date: -1 });

    if (!meeting) {
        meeting = new Meeting({
            user_id: user.username,
            meetingCode,
            date: new Date()
        });
    }

    if (title && String(title).trim()) {
        meeting.title = String(title).trim().slice(0, 120);
    }

    return meeting;
};

const summarizeMeeting = async (req, res) => {
    const {
        meetingCode,
        transcript = [],
        messages = [],
        mode = "full",
        meetingMode = "general",
        agenda = [],
        whiteboardSnapshot = "",
        whiteboardNotes = "",
        token,
        save = false,
        title = ""
    } = req.body || {};

    const entries = normalizeTranscriptEntries(transcript, messages);

    if (entries.length === 0) {
        return res.status(httpStatus.BAD_REQUEST).json({
            message: "There is no transcript or chat content to summarize yet. Enable live captions, send a chat message, or add a note first."
        });
    }

    const selectedMode = MODE_CONFIGS[meetingMode] ? meetingMode : "general";
    const modeConfig = MODE_CONFIGS[selectedMode];
    const conversationLog = formatConversationLog(entries, true).slice(-60000);
    const talkTime = computeTalkTime(entries);

    const agendaBlock = Array.isArray(agenda) && agenda.length > 0
        ? `\nAgenda items:\n${agenda.map((a) => `- [${a.completed ? "x" : " "}] ${a.text}`).join("\n")}\n`
        : "";

    const whiteboardBlock = whiteboardNotes
        ? `\nWhiteboard diagram notes:\n${String(whiteboardNotes).slice(0, 4000)}\n`
        : "";

    const modeInstructions =
        mode === "catchup"
            ? `A participant just joined late. Write a fast, crystal-clear "Catch Me Up" briefing covering what has been discussed so far so they can jump in within 15 seconds. Keep overview crisp (2-3 sentences), focus keyPoints on what matters right now, and include any decisions or action items so far.`
            : `Write a thorough, well-structured post-meeting summary in "${modeConfig.label}" mode. ${modeConfig.instruction} Extract concrete decisions, clear action items (with owner and deadline whenever mentioned, otherwise "Unassigned" / "Not specified"), short topic tags, overall tone/sentiment, 3-6 chronological timeline moments referencing the exact #index from the log, and a polished followUpMessage ready for email or Slack.`;

    const prompt = `You are NexusMeet AI, an expert meeting assistant.
${modeInstructions}
Rules:
- Only use facts present in the conversation log (plus agenda/whiteboard notes if provided). Do not invent names, dates, or decisions.
- If no decisions were made, return an empty array for "decisions".
- If no action items were mentioned, return an empty array for "actionItems".
- For "timeline", use valid #index integers between 0 and ${entries.length - 1}.
- Keep bullet items concise and specific.

Meeting code: ${meetingCode || "Unknown"}${agendaBlock}${whiteboardBlock}
Conversation log (indexed #0 to #${entries.length - 1}):
${conversationLog}`;

    try {
        const { text, model } = await callGemini({
            prompt,
            jsonSchema: SUMMARY_RESPONSE_SCHEMA
        });

        let parsed;
        try {
            parsed = JSON.parse(text);
        } catch {
            return res.status(502).json({
                message: "AI returned an unexpected format. Please try again."
            });
        }

        const safeTimeline = Array.isArray(parsed.timeline)
            ? parsed.timeline
                  .map((t) => {
                      const rawIdx = Number(t?.entryIndex);
                      const entryIndex = Number.isFinite(rawIdx)
                          ? Math.min(Math.max(Math.round(rawIdx), 0), entries.length - 1)
                          : 0;
                      return {
                          label: String(t?.label || "").trim(),
                          timestamp: String(t?.timestamp || "").trim(),
                          quote: String(t?.quote || "").trim(),
                          entryIndex
                      };
                  })
                  .filter((t) => t.label)
                  .slice(0, 8)
            : [];

        const summary = {
            mode: selectedMode,
            overview: parsed.overview || "",
            keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
            decisions: Array.isArray(parsed.decisions) ? parsed.decisions : [],
            actionItems: Array.isArray(parsed.actionItems)
                ? parsed.actionItems
                      .map((item) => ({
                          id: crypto.randomBytes(6).toString("hex"),
                          task: String(item?.task || "").trim(),
                          owner: String(item?.owner || "Unassigned").trim(),
                          deadline: String(item?.deadline || "Not specified").trim(),
                          completed: false
                      }))
                      .filter((item) => item.task)
                : [],
            modeSections: Array.isArray(parsed.modeSections)
                ? parsed.modeSections
                      .map((sec) => ({
                          heading: String(sec?.heading || "").trim(),
                          items: Array.isArray(sec?.items) ? sec.items.map((x) => String(x || "").trim()).filter(Boolean) : []
                      }))
                      .filter((sec) => sec.heading && sec.items.length > 0)
                : [],
            timeline: safeTimeline,
            topics: Array.isArray(parsed.topics) ? parsed.topics : [],
            followUpMessage: parsed.followUpMessage || "",
            sentiment: parsed.sentiment || "Neutral",
            generatedAt: new Date(),
            model
        };

        let saved = false;
        let meetingId = null;

        if (save && token && meetingCode) {
            const user = await User.findOne({ token });
            if (user) {
                const meeting = await findOrCreateMeeting({ user, meetingCode, title });
                meeting.transcript = entries;
                meeting.talkTime = talkTime;
                meeting.summary = summary;
                if (Array.isArray(agenda) && agenda.length > 0) {
                    meeting.agenda = agenda.map((a, idx) => ({
                        id: String(a?.id || `ag-${idx}`),
                        text: String(a?.text || "").trim(),
                        completed: Boolean(a?.completed),
                        note: String(a?.note || "").trim()
                    })).filter((a) => a.text);
                }
                if (whiteboardSnapshot && typeof whiteboardSnapshot === "string" && whiteboardSnapshot.startsWith("data:image/")) {
                    meeting.whiteboardSnapshot = whiteboardSnapshot.slice(0, 2_500_000);
                }
                if (whiteboardNotes && typeof whiteboardNotes === "string") {
                    meeting.whiteboardNotes = whiteboardNotes.slice(0, 10000);
                }
                await meeting.save();
                saved = true;
                meetingId = meeting._id;
            }
        }

        return res.status(httpStatus.OK).json({
            summary,
            talkTime,
            saved,
            meetingId,
            entryCount: entries.length
        });
    } catch (e) {
        const status = e.statusCode || 500;
        return res.status(status).json({
            message: e.message || "Failed to generate meeting summary."
        });
    }
};

const askMeeting = async (req, res) => {
    const { transcript = [], messages = [], question = "" } = req.body || {};

    if (!question || !String(question).trim()) {
        return res.status(httpStatus.BAD_REQUEST).json({
            message: "Please enter a question about the meeting."
        });
    }

    const entries = normalizeTranscriptEntries(transcript, messages);
    if (entries.length === 0) {
        return res.status(httpStatus.BAD_REQUEST).json({
            message: "There is no transcript or chat content to search yet."
        });
    }

    const conversationLog = formatConversationLog(entries).slice(-60000);
    const prompt = `You are NexusMeet AI. Answer the user's question based ONLY on the meeting conversation log below.
Be concise (2-5 sentences or short bullets). If the answer is not in the log, say so clearly.

Conversation log:
${conversationLog}

Question: ${String(question).trim()}`;

    try {
        const { text, model } = await callGemini({ prompt });
        return res.status(httpStatus.OK).json({ answer: text, model });
    } catch (e) {
        const status = e.statusCode || 500;
        return res.status(status).json({
            message: e.message || "Failed to answer question."
        });
    }
};

const translateCaption = async (req, res) => {
    const { text = "", targetLanguage = "Spanish" } = req.body || {};
    const cleanText = String(text || "").trim();

    if (!cleanText) {
        return res.status(httpStatus.BAD_REQUEST).json({ message: "Text is required for translation." });
    }

    const prompt = `Translate the following spoken meeting caption into ${String(targetLanguage).trim()}.
Return ONLY the natural translated text with no quotes, labels, or explanations.

Caption: ${cleanText}`;

    try {
        const { text: translatedText } = await callGemini({ prompt, temperature: 0.1, preferFast: true, timeoutMs: 8000 });
        return res.status(httpStatus.OK).json({ translatedText });
    } catch (e) {
        const status = e.statusCode || 500;
        return res.status(status).json({
            message: e.message || "Failed to translate caption."
        });
    }
};

const checkAgendaProgress = async (req, res) => {
    const { agenda = [], transcript = [], messages = [] } = req.body || {};

    if (!Array.isArray(agenda) || agenda.length === 0) {
        return res.status(httpStatus.BAD_REQUEST).json({ message: "Add at least one agenda item first." });
    }

    const entries = normalizeTranscriptEntries(transcript, messages);
    if (entries.length === 0) {
        return res.status(httpStatus.BAD_REQUEST).json({
            message: "No transcript or chat content yet to check against the agenda."
        });
    }

    const conversationLog = formatConversationLog(entries).slice(-35000);
    const agendaText = agenda
        .map((a) => `id="${a.id}" | completed=${Boolean(a.completed)} | text="${a.text}"`)
        .join("\n");

    const prompt = `You are NexusMeet AI tracking a live meeting agenda.
Compare the agenda items against the conversation log:
- Mark an item completed=true only if it has been meaningfully discussed or resolved in the log (keep already completed items true).
- Give a very brief note (max 10 words) for each item.
- Set currentFocus to what the latest lines of the conversation are about.
- If the most recent discussion is clearly unrelated to ALL agenda items, set offTopicWarning to a polite 1-sentence reminder; otherwise return "".

Agenda:
${agendaText}

Conversation log:
${conversationLog}`;

    try {
        const { text } = await callGemini({
            prompt,
            jsonSchema: AGENDA_RESPONSE_SCHEMA,
            temperature: 0.2
        });
        const parsed = JSON.parse(text);
        return res.status(httpStatus.OK).json({
            items: Array.isArray(parsed.items) ? parsed.items : [],
            currentFocus: parsed.currentFocus || "",
            offTopicWarning: parsed.offTopicWarning || ""
        });
    } catch (e) {
        const status = e.statusCode || 500;
        return res.status(status).json({
            message: e.message || "Failed to check agenda progress."
        });
    }
};

const analyzeWhiteboard = async (req, res) => {
    const { imageDataUrl = "", context = "", token, meetingCode, save = false } = req.body || {};

    if (!imageDataUrl || !String(imageDataUrl).startsWith("data:image/")) {
        return res.status(httpStatus.BAD_REQUEST).json({
            message: "Please provide a valid whiteboard image snapshot."
        });
    }

    const match = String(imageDataUrl).match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!match) {
        return res.status(httpStatus.BAD_REQUEST).json({
            message: "Unsupported image format."
        });
    }

    const [, mimeType, base64Data] = match;

    const prompt = `You are NexusMeet AI. Analyze this collaborative meeting whiteboard sketch or diagram.
Identify any boxes, labels, arrows, flows, wireframes, or handwritten notes.
Return a crisp title and clean concise markdown bullet notes summarizing what the whiteboard depicts. If the board appears mostly blank, say so honestly.${context ? `\nMeeting context: ${String(context).slice(0, 1000)}` : ""}`;

    try {
        const { text } = await callGemini({
            parts: [
                { text: prompt },
                {
                    inline_data: {
                        mime_type: mimeType,
                        data: base64Data
                    }
                }
            ],
            jsonSchema: WHITEBOARD_RESPONSE_SCHEMA,
            temperature: 0.2
        });

        const parsed = JSON.parse(text);
        const notes = parsed.title ? `**${parsed.title}**\n\n${parsed.notes || ""}` : (parsed.notes || "");

        if (save && token && meetingCode) {
            const user = await User.findOne({ token });
            if (user) {
                const meeting = await findOrCreateMeeting({ user, meetingCode });
                meeting.whiteboardSnapshot = String(imageDataUrl).slice(0, 2_500_000);
                meeting.whiteboardNotes = notes.slice(0, 10000);
                await meeting.save();
            }
        }

        return res.status(httpStatus.OK).json({
            title: parsed.title || "Whiteboard Notes",
            notes
        });
    } catch (e) {
        const status = e.statusCode || 500;
        return res.status(status).json({
            message: e.message || "Failed to analyze whiteboard."
        });
    }
};

const askCrossMeetingBrain = async (req, res) => {
    const { token, question = "" } = req.body || {};

    if (!token) {
        return res.status(httpStatus.UNAUTHORIZED).json({ message: "Please log in to query your meeting memory." });
    }
    if (!question || !String(question).trim()) {
        return res.status(httpStatus.BAD_REQUEST).json({ message: "Please enter a question." });
    }

    try {
        const user = await User.findOne({ token });
        if (!user) {
            return res.status(httpStatus.UNAUTHORIZED).json({ message: "Invalid token." });
        }

        const meetings = await Meeting.find({ user_id: user.username })
            .sort({ date: -1 })
            .limit(40);

        const usableMeetings = meetings.filter(
            (m) => (m.summary && m.summary.overview) || m.whiteboardNotes || (m.transcript && m.transcript.length > 0)
        );

        if (usableMeetings.length === 0) {
            return res.status(httpStatus.BAD_REQUEST).json({
                message: "No summarized meetings yet. Generate at least one meeting summary to build your NexusMeet Brain."
            });
        }

        const digest = usableMeetings
            .map((m) => {
                const dateStr = new Date(m.date).toISOString().slice(0, 10);
                const lines = [`=== Meeting "${m.title || m.meetingCode}" (code: ${m.meetingCode}, date: ${dateStr}) ===`];
                if (m.summary?.overview) lines.push(`Overview: ${m.summary.overview}`);
                if (m.summary?.decisions?.length) lines.push(`Decisions: ${m.summary.decisions.join("; ")}`);
                if (m.summary?.actionItems?.length) {
                    lines.push(
                        `Action Items: ${m.summary.actionItems
                            .map((a) => `[${a.completed ? "DONE" : "OPEN"}] ${a.task} (${a.owner}, due ${a.deadline})`)
                            .join("; ")}`
                    );
                }
                if (m.summary?.keyPoints?.length) lines.push(`Key Points: ${m.summary.keyPoints.join("; ")}`);
                if (m.whiteboardNotes) lines.push(`Whiteboard: ${m.whiteboardNotes.slice(0, 400)}`);
                return lines.join("\n");
            })
            .join("\n\n")
            .slice(0, 60000);

        const prompt = `You are NexusMeet Brain, a cross-meeting AI memory assistant.
Answer the user's question using ONLY the meeting archive below.
Always mention the specific meeting title/code and date when citing facts. Keep the response clean, scannable, and concise.

Meeting archive (${usableMeetings.length} meetings):
${digest}

Question: ${String(question).trim()}`;

        const { text, model } = await callGemini({ prompt });
        const sources = usableMeetings.slice(0, 8).map((m) => ({
            meetingId: m._id,
            meetingCode: m.meetingCode,
            title: m.title || m.meetingCode,
            date: m.date
        }));

        return res.status(httpStatus.OK).json({
            answer: text,
            model,
            meetingsSearched: usableMeetings.length,
            sources
        });
    } catch (e) {
        const status = e.statusCode || 500;
        return res.status(status).json({
            message: e.message || "Failed to query meeting memory."
        });
    }
};

const getAllActionItems = async (req, res) => {
    const { token } = req.query;
    if (!token) {
        return res.status(httpStatus.UNAUTHORIZED).json({ message: "Authentication token required." });
    }

    try {
        const user = await User.findOne({ token });
        if (!user) {
            return res.status(httpStatus.UNAUTHORIZED).json({ message: "Invalid token." });
        }

        const meetings = await Meeting.find({
            user_id: user.username,
            "summary.actionItems.0": { $exists: true }
        }).sort({ date: -1 });

        const items = [];
        for (const m of meetings) {
            (m.summary?.actionItems || []).forEach((item, idx) => {
                items.push({
                    meetingId: m._id,
                    meetingCode: m.meetingCode,
                    meetingTitle: m.title || m.meetingCode,
                    meetingDate: m.date,
                    itemIndex: idx,
                    id: item.id || `${m._id}-${idx}`,
                    task: item.task,
                    owner: item.owner || "Unassigned",
                    deadline: item.deadline || "Not specified",
                    completed: Boolean(item.completed)
                });
            });
        }

        return res.status(httpStatus.OK).json({ items });
    } catch (e) {
        return res.status(500).json({ message: `Something went wrong ${e}` });
    }
};

const toggleActionItem = async (req, res) => {
    const { meetingId, itemIndex } = req.params;
    const { token, completed } = req.body || {};

    if (!token) {
        return res.status(httpStatus.UNAUTHORIZED).json({ message: "Authentication token required." });
    }

    try {
        const user = await User.findOne({ token });
        if (!user) {
            return res.status(httpStatus.UNAUTHORIZED).json({ message: "Invalid token." });
        }

        const meeting = await Meeting.findOne({ _id: meetingId, user_id: user.username });
        if (!meeting || !meeting.summary?.actionItems) {
            return res.status(httpStatus.NOT_FOUND).json({ message: "Meeting or action item not found." });
        }

        const idx = Number(itemIndex);
        if (!Number.isInteger(idx) || idx < 0 || idx >= meeting.summary.actionItems.length) {
            return res.status(httpStatus.BAD_REQUEST).json({ message: "Invalid action item index." });
        }

        meeting.summary.actionItems[idx].completed =
            typeof completed === "boolean" ? completed : !meeting.summary.actionItems[idx].completed;

        meeting.markModified("summary.actionItems");
        await meeting.save();

        return res.status(httpStatus.OK).json({
            meeting,
            item: meeting.summary.actionItems[idx]
        });
    } catch (e) {
        return res.status(500).json({ message: `Something went wrong ${e}` });
    }
};

const getMeetingByCode = async (req, res) => {
    const { meetingCode } = req.params;
    const { token } = req.query;

    if (!token) {
        return res.status(httpStatus.UNAUTHORIZED).json({ message: "Authentication token required." });
    }

    try {
        const user = await User.findOne({ token });
        if (!user) {
            return res.status(httpStatus.UNAUTHORIZED).json({ message: "Invalid token." });
        }

        const meeting = await Meeting.findOne({
            user_id: user.username,
            meetingCode
        }).sort({ date: -1 });

        if (!meeting) {
            return res.status(httpStatus.NOT_FOUND).json({ message: "Meeting not found." });
        }

        return res.status(httpStatus.OK).json(meeting);
    } catch (e) {
        return res.status(500).json({ message: `Something went wrong ${e}` });
    }
};

export {
    summarizeMeeting,
    askMeeting,
    translateCaption,
    checkAgendaProgress,
    analyzeWhiteboard,
    askCrossMeetingBrain,
    getAllActionItems,
    toggleActionItem,
    getMeetingByCode
};
