import React, { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AuthContext } from '../contexts/AuthContext'
import { useNavigate } from 'react-router-dom';
import {
    Alert,
    Box,
    Button,
    Card,
    CardActions,
    CardContent,
    Checkbox,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    FormControl,
    IconButton,
    InputLabel,
    MenuItem,
    Paper,
    Select,
    Stack,
    Tab,
    Tabs,
    TextField,
    Typography
} from '@mui/material';
import HomeIcon from '@mui/icons-material/Home';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import VideoCallIcon from '@mui/icons-material/VideoCall';
import AssignmentTurnedInOutlinedIcon from '@mui/icons-material/AssignmentTurnedInOutlined';
import PsychologyIcon from '@mui/icons-material/Psychology';
import HistoryIcon from '@mui/icons-material/History';
import SendIcon from '@mui/icons-material/Send';
import SummaryView from '../components/SummaryView';
import { getModeLabel } from '../utils/formatSummary';
import withAuth from '../utils/withAuth';

const BRAIN_PROMPTS = [
    "What decisions have we made across recent meetings?",
    "Summarize all open action items and who owns them.",
    "What blockers or risks came up in our last few calls?"
];

function History() {

    const {
        getHistoryOfUser,
        getAllActionItems,
        toggleActionItem,
        askMeetingBrain
    } = useContext(AuthContext);

    const [activeTab, setActiveTab] = useState("meetings");
    const [meetings, setMeetings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [selectedMeeting, setSelectedMeeting] = useState(null);
    const [highlightTranscriptIdx, setHighlightTranscriptIdx] = useState(null);
    const transcriptRefs = useRef({});

    // Action Board state
    const [actionItems, setActionItems] = useState([]);
    const [actionLoading, setActionLoading] = useState(false);
    const [actionError, setActionError] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [ownerFilter, setOwnerFilter] = useState("all");

    // Cross-Meeting Brain state
    const [brainQuestion, setBrainQuestion] = useState("");
    const [brainAnswer, setBrainAnswer] = useState("");
    const [brainSources, setBrainSources] = useState([]);
    const [brainCount, setBrainCount] = useState(0);
    const [brainLoading, setBrainLoading] = useState(false);
    const [brainError, setBrainError] = useState("");

    const routeTo = useNavigate();

    const loadHistory = async () => {
        setLoading(true);
        setError("");
        try {
            const history = await getHistoryOfUser();
            setMeetings(Array.isArray(history) ? history : []);
        } catch (err) {
            setError(err?.response?.data?.message || "Could not load meeting history.");
        } finally {
            setLoading(false);
        }
    };

    const loadActionItems = async () => {
        setActionLoading(true);
        setActionError("");
        try {
            const res = await getAllActionItems();
            setActionItems(Array.isArray(res?.items) ? res.items : []);
        } catch (err) {
            setActionError(err?.response?.data?.message || "Could not load action items.");
        } finally {
            setActionLoading(false);
        }
    };

    useEffect(() => {
        loadHistory();
        loadActionItems();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (highlightTranscriptIdx === null || !selectedMeeting) return;
        const timer = setTimeout(() => {
            const el = transcriptRefs.current[highlightTranscriptIdx];
            if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 80);
        const clearTimer = setTimeout(() => setHighlightTranscriptIdx(null), 4000);
        return () => {
            clearTimeout(timer);
            clearTimeout(clearTimer);
        };
    }, [highlightTranscriptIdx, selectedMeeting]);

    const formatDate = (dateString) => {
        const date = new Date(dateString);
        const day = date.getDate().toString().padStart(2, "0");
        const month = (date.getMonth() + 1).toString().padStart(2, "0");
        const year = date.getFullYear();
        const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

        return `${day}/${month}/${year} • ${time}`;
    };

    const owners = useMemo(() => {
        const unique = new Set(actionItems.map((i) => i.owner || "Unassigned"));
        return Array.from(unique).sort();
    }, [actionItems]);

    const filteredActionItems = useMemo(() => {
        return actionItems.filter((item) => {
            if (statusFilter === "open" && item.completed) return false;
            if (statusFilter === "done" && !item.completed) return false;
            if (ownerFilter !== "all" && (item.owner || "Unassigned") !== ownerFilter) return false;
            return true;
        });
    }, [actionItems, statusFilter, ownerFilter]);

    const openActionCount = useMemo(
        () => actionItems.filter((item) => !item.completed).length,
        [actionItems]
    );

    const handleToggleAction = async (meetingId, itemIndex, completed) => {
        try {
            const res = await toggleActionItem({ meetingId, itemIndex, completed });
            const updatedMeeting = res?.meeting;

            setActionItems((prev) =>
                prev.map((item) =>
                    item.meetingId === meetingId && item.itemIndex === itemIndex
                        ? { ...item, completed }
                        : item
                )
            );

            if (updatedMeeting) {
                setMeetings((prev) =>
                    prev.map((m) => (m._id === meetingId ? updatedMeeting : m))
                );
                if (selectedMeeting?._id === meetingId) {
                    setSelectedMeeting(updatedMeeting);
                }
            }
        } catch (err) {
            setActionError(err?.response?.data?.message || "Failed to update action item.");
        }
    };

    const handleAskBrain = async (questionOverride) => {
        const q = String(questionOverride ?? brainQuestion).trim();
        if (!q) return;
        setBrainQuestion(q);
        setBrainError("");
        setBrainAnswer("");
        setBrainSources([]);
        setBrainLoading(true);

        try {
            const res = await askMeetingBrain({ question: q });
            setBrainAnswer(res.answer || "");
            setBrainSources(Array.isArray(res.sources) ? res.sources : []);
            setBrainCount(res.meetingsSearched || 0);
        } catch (err) {
            setBrainError(err?.response?.data?.message || "Could not query NexusMeet Brain.");
        } finally {
            setBrainLoading(false);
        }
    };

    const openMeetingById = (meetingId) => {
        const found = meetings.find((m) => m._id === meetingId);
        if (found) setSelectedMeeting(found);
    };

    return (
        <Box sx={{ maxWidth: 960, mx: "auto", p: 3, textAlign: "left" }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1} sx={{ mb: 2 }}>
                <Stack direction="row" alignItems="center" spacing={1}>
                    <IconButton onClick={() => routeTo("/home")}>
                        <HomeIcon />
                    </IconButton>
                    <Box>
                        <Typography variant="h5" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                            NexusMeet Workspace
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            Saved AI summaries, action items, and cross-meeting memory
                        </Typography>
                    </Box>
                </Stack>
                <Button
                    variant="contained"
                    startIcon={<VideoCallIcon />}
                    onClick={() => routeTo("/home")}
                >
                    New Meeting
                </Button>
            </Stack>

            <Paper variant="outlined" sx={{ mb: 3, borderRadius: 2 }}>
                <Tabs
                    value={activeTab}
                    onChange={(_, val) => setActiveTab(val)}
                    variant="scrollable"
                    scrollButtons="auto"
                >
                    <Tab
                        value="meetings"
                        icon={<HistoryIcon fontSize="small" />}
                        iconPosition="start"
                        label={`Meetings (${meetings.length})`}
                    />
                    <Tab
                        value="actions"
                        icon={<AssignmentTurnedInOutlinedIcon fontSize="small" />}
                        iconPosition="start"
                        label={`Action Board${openActionCount ? ` (${openActionCount} open)` : ""}`}
                    />
                    <Tab
                        value="brain"
                        icon={<PsychologyIcon fontSize="small" />}
                        iconPosition="start"
                        label="NexusMeet Brain"
                    />
                </Tabs>
            </Paper>

            {/* TAB 1: MEETINGS & SUMMARIES */}
            {activeTab === "meetings" && (
                <>
                    {loading && (
                        <Box sx={{ textAlign: "center", py: 6 }}>
                            <CircularProgress />
                        </Box>
                    )}

                    {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

                    {!loading && !error && meetings.length === 0 && (
                        <Card variant="outlined">
                            <CardContent>
                                <Typography color="text.secondary">
                                    No meetings yet. Join a call from Home to start tracking meetings and AI summaries.
                                </Typography>
                            </CardContent>
                        </Card>
                    )}

                    <Stack spacing={2}>
                        {meetings.map((e, i) => {
                            const hasSummary = Boolean(e.summary && e.summary.overview);
                            const actionCount = e.summary?.actionItems?.length || 0;
                            const doneCount = e.summary?.actionItems?.filter((a) => a.completed).length || 0;

                            return (
                                <Card key={e._id || i} variant="outlined" sx={{ borderRadius: 2 }}>
                                    <CardContent>
                                        <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1} sx={{ mb: 0.75 }}>
                                            <Typography variant="h6" sx={{ fontWeight: 600 }}>
                                                {e.title || `Meeting: ${e.meetingCode}`}
                                            </Typography>
                                            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                                                {e.summary?.mode && e.summary.mode !== "general" && (
                                                    <Chip
                                                        size="small"
                                                        sx={{ bgcolor: "#ede9fe", color: "#5b21b6" }}
                                                        label={getModeLabel(e.summary.mode)}
                                                    />
                                                )}
                                                {actionCount > 0 && (
                                                    <Chip
                                                        size="small"
                                                        variant="outlined"
                                                        color={doneCount === actionCount ? "success" : "warning"}
                                                        label={`${doneCount}/${actionCount} tasks`}
                                                    />
                                                )}
                                                {hasSummary ? (
                                                    <Chip
                                                        size="small"
                                                        color="primary"
                                                        icon={<AutoAwesomeIcon />}
                                                        label="AI Summary"
                                                    />
                                                ) : (
                                                    <Chip size="small" variant="outlined" label="No summary" />
                                                )}
                                            </Stack>
                                        </Stack>

                                        <Typography variant="body2" color="text.secondary" sx={{ mb: hasSummary ? 1 : 0 }}>
                                            Code: <strong>{e.meetingCode}</strong> • {formatDate(e.date)}
                                            {e.whiteboardSnapshot ? " • Whiteboard attached" : ""}
                                        </Typography>

                                        {hasSummary && (
                                            <Typography variant="body2" sx={{ color: "text.primary" }}>
                                                {e.summary.overview}
                                            </Typography>
                                        )}
                                    </CardContent>
                                    <CardActions sx={{ px: 2, pb: 1.5 }}>
                                        {hasSummary && (
                                            <Button
                                                size="small"
                                                variant="contained"
                                                startIcon={<AutoAwesomeIcon />}
                                                onClick={() => setSelectedMeeting(e)}
                                            >
                                                View Summary
                                            </Button>
                                        )}
                                        <Button
                                            size="small"
                                            variant="outlined"
                                            startIcon={<VideoCallIcon />}
                                            onClick={() => routeTo(`/${e.meetingCode}`)}
                                        >
                                            Rejoin
                                        </Button>
                                    </CardActions>
                                </Card>
                            );
                        })}
                    </Stack>
                </>
            )}

            {/* TAB 2: INTERACTIVE ACTION ITEM BOARD */}
            {activeTab === "actions" && (
                <Box>
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }} sx={{ mb: 2 }}>
                        <FormControl size="small" sx={{ minWidth: 140 }}>
                            <InputLabel>Status</InputLabel>
                            <Select value={statusFilter} label="Status" onChange={(e) => setStatusFilter(e.target.value)}>
                                <MenuItem value="all">All ({actionItems.length})</MenuItem>
                                <MenuItem value="open">Open ({openActionCount})</MenuItem>
                                <MenuItem value="done">Completed ({actionItems.length - openActionCount})</MenuItem>
                            </Select>
                        </FormControl>

                        <FormControl size="small" sx={{ minWidth: 160 }}>
                            <InputLabel>Owner</InputLabel>
                            <Select value={ownerFilter} label="Owner" onChange={(e) => setOwnerFilter(e.target.value)}>
                                <MenuItem value="all">All Owners</MenuItem>
                                {owners.map((owner) => (
                                    <MenuItem key={owner} value={owner}>{owner}</MenuItem>
                                ))}
                            </Select>
                        </FormControl>

                        <Box sx={{ flexGrow: 1 }} />
                        <Button size="small" variant="outlined" onClick={loadActionItems} disabled={actionLoading}>
                            Refresh
                        </Button>
                    </Stack>

                    {actionError && <Alert severity="error" sx={{ mb: 2 }}>{actionError}</Alert>}

                    {actionLoading ? (
                        <Box sx={{ textAlign: "center", py: 5 }}>
                            <CircularProgress />
                        </Box>
                    ) : filteredActionItems.length === 0 ? (
                        <Card variant="outlined">
                            <CardContent>
                                <Typography color="text.secondary">
                                    No matching action items yet. Generate a meeting summary to automatically extract tasks and owners.
                                </Typography>
                            </CardContent>
                        </Card>
                    ) : (
                        <Stack spacing={1.25}>
                            {filteredActionItems.map((item) => (
                                <Paper
                                    key={item.id}
                                    variant="outlined"
                                    sx={{
                                        p: 1.5,
                                        borderRadius: 2,
                                        bgcolor: item.completed ? "#f0fdf4" : "#ffffff"
                                    }}
                                >
                                    <Stack direction="row" spacing={1} alignItems="flex-start">
                                        <Checkbox
                                            checked={Boolean(item.completed)}
                                            onChange={() => handleToggleAction(item.meetingId, item.itemIndex, !item.completed)}
                                            sx={{ mt: -0.5 }}
                                        />
                                        <Box sx={{ flex: 1, minWidth: 0 }}>
                                            <Typography
                                                variant="body1"
                                                sx={{
                                                    fontWeight: 600,
                                                    textDecoration: item.completed ? "line-through" : "none",
                                                    color: item.completed ? "text.secondary" : "text.primary"
                                                }}
                                            >
                                                {item.task}
                                            </Typography>
                                            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
                                                <Chip size="small" label={`Owner: ${item.owner || "Unassigned"}`} />
                                                <Chip size="small" variant="outlined" label={`Due: ${item.deadline || "Not specified"}`} />
                                                <Chip
                                                    size="small"
                                                    color="primary"
                                                    variant="outlined"
                                                    label={item.meetingTitle}
                                                    onClick={() => openMeetingById(item.meetingId)}
                                                />
                                            </Stack>
                                        </Box>
                                    </Stack>
                                </Paper>
                            ))}
                        </Stack>
                    )}
                </Box>
            )}

            {/* TAB 3: CROSS-MEETING BRAIN */}
            {activeTab === "brain" && (
                <Card variant="outlined" sx={{ borderRadius: 2 }}>
                    <CardContent>
                        <Stack spacing={2}>
                            <Box>
                                <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.25 }}>
                                    Ask Across All Your Meetings
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                    Query decisions, owners, deadlines, and notes across your entire NexusMeet history.
                                </Typography>
                            </Box>

                            <Stack direction="row" spacing={1}>
                                <TextField
                                    fullWidth
                                    size="small"
                                    value={brainQuestion}
                                    onChange={(e) => setBrainQuestion(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") handleAskBrain();
                                    }}
                                    placeholder="e.g. What did we decide about launch pricing last week?"
                                />
                                <Button
                                    variant="contained"
                                    endIcon={brainLoading ? <CircularProgress size={16} color="inherit" /> : <SendIcon />}
                                    onClick={() => handleAskBrain()}
                                    disabled={brainLoading || !brainQuestion.trim()}
                                    sx={{ whiteSpace: "nowrap" }}
                                >
                                    Ask
                                </Button>
                            </Stack>

                            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                                {BRAIN_PROMPTS.map((p) => (
                                    <Chip
                                        key={p}
                                        size="small"
                                        variant="outlined"
                                        label={p}
                                        onClick={() => handleAskBrain(p)}
                                        disabled={brainLoading}
                                    />
                                ))}
                            </Stack>

                            {brainError && <Alert severity="error">{brainError}</Alert>}

                            {brainAnswer && (
                                <Paper variant="outlined" sx={{ p: 2, bgcolor: "#f8fafc", borderRadius: 2 }}>
                                    <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                                        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#3730a3" }}>
                                            NexusMeet Brain Answer
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            Searched {brainCount} meeting{brainCount === 1 ? "" : "s"}
                                        </Typography>
                                    </Stack>
                                    <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", lineHeight: 1.65 }}>
                                        {brainAnswer}
                                    </Typography>

                                    {brainSources.length > 0 && (
                                        <>
                                            <Divider sx={{ my: 1.5 }} />
                                            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.75 }}>
                                                Meetings referenced in memory:
                                            </Typography>
                                            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                                                {brainSources.map((src) => (
                                                    <Chip
                                                        key={src.meetingId}
                                                        size="small"
                                                        label={`${src.title} (${new Date(src.date).toLocaleDateString()})`}
                                                        onClick={() => openMeetingById(src.meetingId)}
                                                    />
                                                ))}
                                            </Stack>
                                        </>
                                    )}
                                </Paper>
                            )}
                        </Stack>
                    </CardContent>
                </Card>
            )}

            {/* MEETING DETAILS MODAL */}
            <Dialog
                open={Boolean(selectedMeeting)}
                onClose={() => {
                    setSelectedMeeting(null);
                    setHighlightTranscriptIdx(null);
                }}
                maxWidth="md"
                fullWidth
            >
                {selectedMeeting && (
                    <>
                        <DialogTitle>
                            {selectedMeeting.title || `Meeting Summary — ${selectedMeeting.meetingCode}`}
                        </DialogTitle>
                        <DialogContent dividers>
                            <SummaryView
                                summary={selectedMeeting.summary}
                                meetingCode={selectedMeeting.meetingCode}
                                title={selectedMeeting.title}
                                talkTime={selectedMeeting.talkTime || []}
                                agenda={selectedMeeting.agenda || []}
                                whiteboardSnapshot={selectedMeeting.whiteboardSnapshot || ""}
                                whiteboardNotes={selectedMeeting.whiteboardNotes || ""}
                                onJumpToTranscript={
                                    selectedMeeting.transcript?.length
                                        ? (idx) => setHighlightTranscriptIdx(idx)
                                        : undefined
                                }
                                onToggleActionItem={(idx, completed) =>
                                    handleToggleAction(selectedMeeting._id, idx, completed)
                                }
                            />

                            {selectedMeeting.agenda?.length > 0 && (
                                <Box sx={{ mt: 3 }}>
                                    <Divider sx={{ mb: 1.5 }} />
                                    <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                                        Agenda ({selectedMeeting.agenda.filter((a) => a.completed).length}/{selectedMeeting.agenda.length} completed)
                                    </Typography>
                                    <Stack spacing={0.5}>
                                        {selectedMeeting.agenda.map((a, idx) => (
                                            <Typography variant="body2" key={a.id || idx} sx={{ color: a.completed ? "text.secondary" : "text.primary" }}>
                                                {a.completed ? "☑" : "☐"} {a.text}{a.note ? ` — ${a.note}` : ""}
                                            </Typography>
                                        ))}
                                    </Stack>
                                </Box>
                            )}

                            {selectedMeeting.transcript?.length > 0 && (
                                <Box sx={{ mt: 3 }}>
                                    <Divider sx={{ mb: 1.5 }} />
                                    <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
                                        Saved Transcript ({selectedMeeting.transcript.length} entries)
                                    </Typography>
                                    <Box sx={{ maxHeight: 260, overflowY: "auto", bgcolor: "#f8fafc", p: 1.5, borderRadius: 1 }}>
                                        {selectedMeeting.transcript.map((entry, idx) => {
                                            const isHighlighted = highlightTranscriptIdx === idx;
                                            return (
                                                <Typography
                                                    ref={(el) => { transcriptRefs.current[idx] = el; }}
                                                    variant="body2"
                                                    key={idx}
                                                    sx={{
                                                        mb: 0.6,
                                                        px: 0.75,
                                                        py: 0.25,
                                                        borderRadius: 1,
                                                        transition: "background-color 0.25s ease",
                                                        bgcolor: isHighlighted ? "#e0e7ff" : "transparent",
                                                        borderLeft: isHighlighted ? "3px solid #4f46e5" : "3px solid transparent"
                                                    }}
                                                >
                                                    <strong>{entry.speaker}</strong>
                                                    {entry.source === "chat" ? " [chat]" : entry.source === "manual" ? " [note]" : ""}: {entry.text}
                                                </Typography>
                                            );
                                        })}
                                    </Box>
                                </Box>
                            )}
                        </DialogContent>
                        <DialogActions>
                            <Button
                                onClick={() => {
                                    setSelectedMeeting(null);
                                    setHighlightTranscriptIdx(null);
                                }}
                            >
                                Close
                            </Button>
                        </DialogActions>
                    </>
                )}
            </Dialog>
        </Box>
    );
}

export default withAuth(History);
