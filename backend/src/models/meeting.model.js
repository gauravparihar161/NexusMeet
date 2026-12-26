import mongoose, { Schema } from "mongoose";

const transcriptEntrySchema = new Schema(
    {
        speaker: { type: String, default: "Participant" },
        text: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
        source: { type: String, enum: ["speech", "chat", "manual"], default: "speech" }
    },
    { _id: false }
);

const actionItemSchema = new Schema(
    {
        id: { type: String, default: "" },
        task: { type: String, required: true },
        owner: { type: String, default: "Unassigned" },
        deadline: { type: String, default: "Not specified" },
        completed: { type: Boolean, default: false }
    },
    { _id: false }
);

const modeSectionSchema = new Schema(
    {
        heading: { type: String, required: true },
        items: { type: [String], default: [] }
    },
    { _id: false }
);

const timelineItemSchema = new Schema(
    {
        label: { type: String, required: true },
        timestamp: { type: String, default: "" },
        quote: { type: String, default: "" },
        entryIndex: { type: Number, default: 0 }
    },
    { _id: false }
);

const talkTimeSchema = new Schema(
    {
        speaker: { type: String, required: true },
        wordCount: { type: Number, default: 0 },
        entryCount: { type: Number, default: 0 },
        estimatedSeconds: { type: Number, default: 0 },
        percentage: { type: Number, default: 0 }
    },
    { _id: false }
);

const agendaItemSchema = new Schema(
    {
        id: { type: String, required: true },
        text: { type: String, required: true },
        completed: { type: Boolean, default: false },
        note: { type: String, default: "" }
    },
    { _id: false }
);

const summarySchema = new Schema(
    {
        mode: { type: String, default: "general" },
        overview: { type: String, default: "" },
        keyPoints: { type: [String], default: [] },
        decisions: { type: [String], default: [] },
        actionItems: { type: [actionItemSchema], default: [] },
        modeSections: { type: [modeSectionSchema], default: [] },
        timeline: { type: [timelineItemSchema], default: [] },
        topics: { type: [String], default: [] },
        followUpMessage: { type: String, default: "" },
        sentiment: { type: String, default: "Neutral" },
        generatedAt: { type: Date },
        model: { type: String, default: "" }
    },
    { _id: false }
);

const meetingSchema = new Schema(
    {
        user_id: { type: String },
        meetingCode: { type: String, required: true },
        title: { type: String, default: "" },
        date: { type: Date, default: Date.now, required: true },
        transcript: { type: [transcriptEntrySchema], default: [] },
        agenda: { type: [agendaItemSchema], default: [] },
        talkTime: { type: [talkTimeSchema], default: [] },
        whiteboardSnapshot: { type: String, default: "" },
        whiteboardNotes: { type: String, default: "" },
        summary: { type: summarySchema, default: undefined }
    }
);

const Meeting = mongoose.model("Meeting", meetingSchema);

export { Meeting };
