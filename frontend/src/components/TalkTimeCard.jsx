import React from "react";
import { Box, LinearProgress, Stack, Typography } from "@mui/material";

const BAR_COLORS = ["#4f46e5", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6"];

export function computeLiveTalkTime(entries = []) {
    const speechEntries = entries.filter((e) => e && e.text && e.source !== "chat");
    const sourceSet = speechEntries.length > 0 ? speechEntries : entries.filter((e) => e && e.text);
    const stats = new Map();

    for (const entry of sourceSet) {
        const speaker = entry.speaker || "Participant";
        const words = String(entry.text).trim().split(/\s+/).filter(Boolean).length;
        const curr = stats.get(speaker) || { speaker, wordCount: 0, entryCount: 0 };
        curr.wordCount += words;
        curr.entryCount += 1;
        stats.set(speaker, curr);
    }

    const total = Array.from(stats.values()).reduce((sum, s) => sum + s.wordCount, 0) || 1;
    return Array.from(stats.values())
        .map((s) => ({
            ...s,
            estimatedSeconds: Math.max(2, Math.round(s.wordCount / 2.3)),
            percentage: Math.round((s.wordCount / total) * 100)
        }))
        .sort((a, b) => b.wordCount - a.wordCount);
}

const formatDuration = (seconds) => {
    if (!seconds || seconds < 60) return `${seconds || 0}s`;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return secs ? `${mins}m ${secs}s` : `${mins}m`;
};

export default function TalkTimeCard({ stats = [], title = "Talk-Time Balance" }) {
    if (!stats || stats.length === 0) return null;

    const topSpeaker = stats[0];
    const imbalanced = stats.length >= 2 && topSpeaker.percentage >= 68;

    return (
        <Box sx={{ p: 1.25, borderRadius: 1.5, border: "1px solid #e2e8f0", bgcolor: "#f8fafc" }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                <Typography variant="caption" sx={{ fontWeight: 700, color: "#0f172a" }}>
                    {title}
                </Typography>
                {imbalanced && (
                    <Typography variant="caption" sx={{ color: "#b45309", fontWeight: 600 }}>
                        {topSpeaker.speaker} leads ({topSpeaker.percentage}%)
                    </Typography>
                )}
            </Stack>

            <Stack spacing={0.85}>
                {stats.map((s, idx) => (
                    <Box key={s.speaker || idx}>
                        <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.25 }}>
                            <Typography variant="caption" sx={{ fontWeight: 600, color: "#334155" }}>
                                {s.speaker}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                {s.percentage}% • ~{formatDuration(s.estimatedSeconds)}
                            </Typography>
                        </Stack>
                        <LinearProgress
                            variant="determinate"
                            value={Math.min(Math.max(s.percentage, 0), 100)}
                            sx={{
                                height: 6,
                                borderRadius: 3,
                                bgcolor: "#e2e8f0",
                                "& .MuiLinearProgress-bar": {
                                    borderRadius: 3,
                                    bgcolor: BAR_COLORS[idx % BAR_COLORS.length]
                                }
                            }}
                        />
                    </Box>
                ))}
            </Stack>
        </Box>
    );
}
