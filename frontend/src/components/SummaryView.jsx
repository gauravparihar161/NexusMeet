import React, { useState } from "react";
import {
    Box,
    Button,
    Checkbox,
    Chip,
    Divider,
    Paper,
    Stack,
    Typography
} from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import CheckIcon from "@mui/icons-material/Check";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import AssignmentTurnedInOutlinedIcon from "@mui/icons-material/AssignmentTurnedInOutlined";
import TimelineIcon from "@mui/icons-material/Timeline";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import DrawIcon from "@mui/icons-material/Draw";
import {
    downloadSummaryMarkdown,
    formatSummaryAsMarkdown,
    getModeLabel
} from "../utils/formatSummary";
import TalkTimeCard from "./TalkTimeCard";

export default function SummaryView({
    summary,
    meetingCode,
    title = "",
    badgeLabel = "",
    talkTime = [],
    agenda = [],
    whiteboardSnapshot = "",
    whiteboardNotes = "",
    onJumpToTranscript,
    onToggleActionItem
}) {
    const [copiedAll, setCopiedAll] = useState(false);
    const [copiedFollowUp, setCopiedFollowUp] = useState(false);

    if (!summary) return null;

    const handleCopy = async (text, setter) => {
        try {
            await navigator.clipboard.writeText(text);
            setter(true);
            setTimeout(() => setter(false), 2000);
        } catch {
            // Clipboard API may be blocked in non-HTTPS contexts
        }
    };

    const extras = { talkTime, whiteboardNotes, agenda };

    return (
        <Box sx={{ textAlign: "left" }}>
            <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
                {badgeLabel && <Chip size="small" color="primary" label={badgeLabel} />}
                {summary.mode && summary.mode !== "general" && (
                    <Chip size="small" sx={{ bgcolor: "#ede9fe", color: "#5b21b6" }} label={getModeLabel(summary.mode)} />
                )}
                {summary.sentiment && (
                    <Chip size="small" variant="outlined" label={`Tone: ${summary.sentiment}`} />
                )}
                <Box sx={{ flexGrow: 1 }} />
                <Button
                    size="small"
                    variant="outlined"
                    startIcon={copiedAll ? <CheckIcon /> : <ContentCopyIcon />}
                    onClick={() => handleCopy(formatSummaryAsMarkdown(summary, meetingCode, title, extras), setCopiedAll)}
                >
                    {copiedAll ? "Copied" : "Copy"}
                </Button>
                <Button
                    size="small"
                    variant="outlined"
                    startIcon={<DownloadIcon />}
                    onClick={() => downloadSummaryMarkdown(summary, meetingCode, title, extras)}
                >
                    .md
                </Button>
            </Stack>

            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                Overview
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5, lineHeight: 1.55 }}>
                {summary.overview}
            </Typography>

            {summary.modeSections?.length > 0 && (
                <Stack spacing={1} sx={{ mb: 1.5 }}>
                    {summary.modeSections.map((sec, idx) => (
                        <Paper key={idx} variant="outlined" sx={{ p: 1.15, bgcolor: "#f5f3ff", borderColor: "#ddd6fe" }}>
                            <Typography variant="caption" sx={{ fontWeight: 700, color: "#5b21b6", display: "block", mb: 0.4 }}>
                                {sec.heading}
                            </Typography>
                            <Box component="ul" sx={{ m: 0, pl: 2 }}>
                                {sec.items.map((it, i) => (
                                    <Typography component="li" variant="body2" key={i} sx={{ mb: 0.25 }}>
                                        {it}
                                    </Typography>
                                ))}
                            </Box>
                        </Paper>
                    ))}
                </Stack>
            )}

            {summary.topics?.length > 0 && (
                <Box sx={{ mb: 1.5 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                        Topics
                    </Typography>
                    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                        {summary.topics.map((topic, idx) => (
                            <Chip key={idx} size="small" label={topic} sx={{ bgcolor: "#eef2ff", color: "#3730a3" }} />
                        ))}
                    </Stack>
                </Box>
            )}

            {summary.keyPoints?.length > 0 && (
                <Box sx={{ mb: 1.5 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                        Key Points
                    </Typography>
                    <Box component="ul" sx={{ m: 0, pl: 2.25 }}>
                        {summary.keyPoints.map((point, idx) => (
                            <Typography component="li" variant="body2" key={idx} sx={{ mb: 0.4 }}>
                                {point}
                            </Typography>
                        ))}
                    </Box>
                </Box>
            )}

            {summary.decisions?.length > 0 && (
                <Box sx={{ mb: 1.5 }}>
                    <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mb: 0.5 }}>
                        <CheckCircleOutlineIcon fontSize="small" color="success" />
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                            Decisions
                        </Typography>
                    </Stack>
                    <Box component="ul" sx={{ m: 0, pl: 2.25 }}>
                        {summary.decisions.map((decision, idx) => (
                            <Typography component="li" variant="body2" key={idx} sx={{ mb: 0.4 }}>
                                {decision}
                            </Typography>
                        ))}
                    </Box>
                </Box>
            )}

            {summary.actionItems?.length > 0 && (
                <Box sx={{ mb: 1.5 }}>
                    <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mb: 0.5 }}>
                        <AssignmentTurnedInOutlinedIcon fontSize="small" color="warning" />
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                            Action Items
                        </Typography>
                    </Stack>
                    <Stack spacing={0.75}>
                        {summary.actionItems.map((item, idx) => (
                            <Paper key={item.id || idx} variant="outlined" sx={{ p: 0.85, bgcolor: item.completed ? "#f0fdf4" : "#fafafa" }}>
                                <Stack direction="row" alignItems="flex-start" spacing={0.5}>
                                    {onToggleActionItem && (
                                        <Checkbox
                                            size="small"
                                            checked={Boolean(item.completed)}
                                            onChange={() => onToggleActionItem(idx, !item.completed)}
                                            sx={{ p: 0.25, mr: 0.5 }}
                                        />
                                    )}
                                    <Box sx={{ minWidth: 0 }}>
                                        <Typography
                                            variant="body2"
                                            sx={{
                                                fontWeight: 600,
                                                textDecoration: item.completed ? "line-through" : "none",
                                                color: item.completed ? "text.secondary" : "text.primary"
                                            }}
                                        >
                                            {item.task}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            Owner: {item.owner || "Unassigned"} • Due: {item.deadline || "Not specified"}
                                        </Typography>
                                    </Box>
                                </Stack>
                            </Paper>
                        ))}
                    </Stack>
                </Box>
            )}

            {summary.timeline?.length > 0 && (
                <Box sx={{ mb: 1.5 }}>
                    <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mb: 0.5 }}>
                        <TimelineIcon fontSize="small" color="primary" />
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                            Replay Timeline
                        </Typography>
                    </Stack>
                    <Stack spacing={0.6}>
                        {summary.timeline.map((moment, idx) => (
                            <Paper
                                key={idx}
                                variant="outlined"
                                onClick={onJumpToTranscript ? () => onJumpToTranscript(moment.entryIndex) : undefined}
                                sx={{
                                    p: 0.9,
                                    cursor: onJumpToTranscript ? "pointer" : "default",
                                    transition: "all 0.15s ease",
                                    "&:hover": onJumpToTranscript ? { bgcolor: "#eef2ff", borderColor: "#818cf8" } : {}
                                }}
                            >
                                <Stack direction="row" spacing={0.75} alignItems="center">
                                    {onJumpToTranscript && <PlayArrowIcon sx={{ fontSize: 16, color: "#4f46e5" }} />}
                                    <Chip
                                        size="small"
                                        label={moment.timestamp || `#${moment.entryIndex}`}
                                        sx={{ height: 20, fontSize: "0.7rem", bgcolor: "#e0e7ff", color: "#3730a3" }}
                                    />
                                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                        {moment.label}
                                    </Typography>
                                </Stack>
                                {moment.quote && (
                                    <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.25, pl: onJumpToTranscript ? 3 : 0, fontStyle: "italic" }}>
                                        “{moment.quote}”
                                    </Typography>
                                )}
                            </Paper>
                        ))}
                    </Stack>
                </Box>
            )}

            {talkTime?.length > 0 && (
                <Box sx={{ mb: 1.5 }}>
                    <TalkTimeCard stats={talkTime} />
                </Box>
            )}

            {(whiteboardSnapshot || whiteboardNotes) && (
                <Box sx={{ mb: 1.5 }}>
                    <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mb: 0.5 }}>
                        <DrawIcon fontSize="small" color="secondary" />
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                            Whiteboard & AI Notes
                        </Typography>
                    </Stack>
                    {whiteboardSnapshot && (
                        <Paper variant="outlined" sx={{ overflow: "hidden", mb: 1, bgcolor: "#fff" }}>
                            <img
                                src={whiteboardSnapshot}
                                alt="Whiteboard snapshot"
                                style={{ width: "100%", display: "block", maxHeight: 220, objectFit: "contain" }}
                            />
                        </Paper>
                    )}
                    {whiteboardNotes && (
                        <Paper variant="outlined" sx={{ p: 1.15, bgcolor: "#f8fafc" }}>
                            <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                                {whiteboardNotes}
                            </Typography>
                        </Paper>
                    )}
                </Box>
            )}

            {summary.followUpMessage && (
                <>
                    <Divider sx={{ my: 1.5 }} />
                    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 0.5 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                            Follow-up Message
                        </Typography>
                        <Button
                            size="small"
                            startIcon={copiedFollowUp ? <CheckIcon /> : <ContentCopyIcon />}
                            onClick={() => handleCopy(summary.followUpMessage, setCopiedFollowUp)}
                        >
                            {copiedFollowUp ? "Copied" : "Copy"}
                        </Button>
                    </Stack>
                    <Paper variant="outlined" sx={{ p: 1.25, bgcolor: "#f8fafc" }}>
                        <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                            {summary.followUpMessage}
                        </Typography>
                    </Paper>
                </>
            )}

            {summary.generatedAt && (
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>
                    Generated {new Date(summary.generatedAt).toLocaleString()}
                    {summary.model ? ` • ${summary.model}` : ""}
                </Typography>
            )}
        </Box>
    );
}
