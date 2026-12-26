export const MEETING_MODES = [
    { value: "general", label: "General" },
    { value: "standup", label: "Standup" },
    { value: "lecture", label: "Lecture" },
    { value: "client", label: "Client Call" },
    { value: "interview", label: "Interview" }
];

export const getModeLabel = (mode) =>
    MEETING_MODES.find((m) => m.value === mode)?.label || "General";

export function formatSummaryAsMarkdown(
    summary,
    meetingCode = "meeting",
    title = "",
    extras = {}
) {
    if (!summary) return "";

    const { talkTime = [], whiteboardNotes = "", agenda = [] } = extras;
    const heading = title ? `# ${title} (${meetingCode})` : `# Meeting Summary — ${meetingCode}`;
    const lines = [heading];

    const meta = [];
    if (summary.mode) meta.push(`Mode: ${getModeLabel(summary.mode)}`);
    if (summary.sentiment) meta.push(`Tone: ${summary.sentiment}`);
    if (summary.generatedAt) meta.push(`Generated: ${new Date(summary.generatedAt).toLocaleString()}`);
    if (meta.length) lines.push(`*${meta.join(" • ")}*`);

    lines.push("", "## Overview", summary.overview || "No overview generated.");

    if (summary.modeSections?.length) {
        summary.modeSections.forEach((sec) => {
            if (!sec.items?.length) return;
            lines.push("", `## ${sec.heading}`, sec.items.map((i) => `- ${i}`).join("\n"));
        });
    }

    if (summary.topics?.length) {
        lines.push("", "## Topics", summary.topics.map((t) => `- ${t}`).join("\n"));
    }

    if (summary.keyPoints?.length) {
        lines.push("", "## Key Points", summary.keyPoints.map((p) => `- ${p}`).join("\n"));
    }

    if (summary.decisions?.length) {
        lines.push("", "## Decisions", summary.decisions.map((d) => `- ${d}`).join("\n"));
    }

    if (summary.actionItems?.length) {
        lines.push(
            "",
            "## Action Items",
            summary.actionItems
                .map(
                    (item) =>
                        `- [${item.completed ? "x" : " "}] ${item.task} *(Owner: ${item.owner || "Unassigned"} | Due: ${item.deadline || "Not specified"})*`
                )
                .join("\n")
        );
    }

    if (summary.timeline?.length) {
        lines.push(
            "",
            "## Replay Timeline",
            summary.timeline
                .map((t) => `- **${t.timestamp || `#${t.entryIndex}`}** — ${t.label}${t.quote ? ` ("${t.quote}")` : ""}`)
                .join("\n")
        );
    }

    if (agenda?.length) {
        lines.push(
            "",
            "## Agenda",
            agenda.map((a) => `- [${a.completed ? "x" : " "}] ${a.text}${a.note ? ` — ${a.note}` : ""}`).join("\n")
        );
    }

    if (talkTime?.length) {
        lines.push(
            "",
            "## Talk-Time Balance",
            talkTime.map((t) => `- ${t.speaker}: ${t.percentage}% (${t.wordCount} words)`).join("\n")
        );
    }

    if (whiteboardNotes) {
        lines.push("", "## Whiteboard AI Notes", whiteboardNotes);
    }

    if (summary.followUpMessage) {
        lines.push("", "## Follow-up Message", summary.followUpMessage);
    }

    return lines.join("\n");
}

export function downloadSummaryMarkdown(summary, meetingCode = "meeting", title = "", extras = {}) {
    const markdown = formatSummaryAsMarkdown(summary, meetingCode, title, extras);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeCode = String(meetingCode || "meeting").replace(/[^a-z0-9-_]/gi, "_");
    link.href = url;
    link.download = `nexusmeet-summary-${safeCode}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}
