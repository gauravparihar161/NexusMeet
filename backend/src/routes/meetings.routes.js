import { Router } from "express";
import {
    analyzeWhiteboard,
    askCrossMeetingBrain,
    askMeeting,
    checkAgendaProgress,
    getAllActionItems,
    getMeetingByCode,
    summarizeMeeting,
    toggleActionItem,
    translateCaption
} from "../controllers/summary.controller.js";
import { createRateLimiter } from "../middleware/rateLimit.js";

const router = Router();
const aiLimiter = createRateLimiter({ windowMs: 60_000, max: 40, message: "AI request limit reached. Please wait a moment." });
const translateLimiter = createRateLimiter({ windowMs: 60_000, max: 120, message: "Translation rate limit reached. Slow down captions slightly." });

router.route("/summarize").post(aiLimiter, summarizeMeeting);
router.route("/ask").post(aiLimiter, askMeeting);
router.route("/translate").post(translateLimiter, translateCaption);
router.route("/agenda-check").post(aiLimiter, checkAgendaProgress);
router.route("/whiteboard-notes").post(aiLimiter, analyzeWhiteboard);
router.route("/brain").post(aiLimiter, askCrossMeetingBrain);
router.route("/action-items/all").get(getAllActionItems);
router.route("/:meetingId/action-items/:itemIndex").patch(toggleActionItem);
router.route("/:meetingCode").get(getMeetingByCode);

export default router;
