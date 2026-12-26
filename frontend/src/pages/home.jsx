import React, { useContext, useState } from 'react'
import withAuth from '../utils/withAuth'
import { useNavigate } from 'react-router-dom'
import "../App.css";
import { Alert, Button, CircularProgress, IconButton, Stack, TextField, Typography } from '@mui/material';
import RestoreIcon from '@mui/icons-material/Restore';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { AuthContext } from '../contexts/AuthContext';

const createMeetingCode = () => {
    const part = () => Math.random().toString(36).slice(2, 5);
    return `${part()}-${part()}-${part()}`;
};

function HomeComponent() {
    const navigate = useNavigate();
    const [meetingCode, setMeetingCode] = useState("");
    const [error, setError] = useState("");
    const [joining, setJoining] = useState(false);

    const { addToUserHistory, handleLogout } = useContext(AuthContext);

    const handleJoinVideoCall = async (codeOverride) => {
        const cleanCode = String(codeOverride ?? meetingCode).trim().replace(/[^a-zA-Z0-9-_]/g, "");
        if (!cleanCode) {
            setError("Please enter a valid meeting code or generate a new one.");
            return;
        }
        setError("");
        setJoining(true);
        try {
            await addToUserHistory(cleanCode);
            navigate(`/${cleanCode}`);
        } catch (err) {
            setError(err?.response?.data?.message || "Could not join meeting. Please try again.");
        } finally {
            setJoining(false);
        }
    };

    return (
        <>
            <div className="navBar">
                <Stack direction="row" spacing={1} alignItems="center">
                    <AutoAwesomeIcon sx={{ color: "#4f46e5" }} />
                    <h2 style={{ margin: 0 }}>NexusMeet</h2>
                </Stack>

                <Stack direction="row" spacing={1} alignItems="center">
                    <IconButton onClick={() => navigate("/history")} title="Workspace & AI Summaries">
                        <RestoreIcon />
                    </IconButton>
                    <Typography
                        variant="body2"
                        sx={{ fontWeight: 600, cursor: "pointer", mr: 1 }}
                        onClick={() => navigate("/history")}
                    >
                        Workspace
                    </Typography>

                    <Button variant="outlined" size="small" onClick={handleLogout}>
                        Logout
                    </Button>
                </Stack>
            </div>

            <div className="meetContainer">
                <div className="leftPanel">
                    <div style={{ maxWidth: 520, textAlign: "left" }}>
                        <h2 style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>
                            Video Meetings with Built-In AI Workspace
                        </h2>
                        <p style={{ color: "#475569", marginBottom: "1.5rem", fontSize: "0.98rem", lineHeight: 1.55 }}>
                            Live translated captions, smart agenda tracking, collaborative whiteboard, AI summaries, action board, and cross-meeting Brain.
                        </p>

                        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
                            <TextField
                                value={meetingCode}
                                onChange={e => setMeetingCode(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") handleJoinVideoCall();
                                }}
                                id="meeting-code-input"
                                label="Meeting Code"
                                placeholder="e.g. standup-team"
                                variant="outlined"
                                size="small"
                                fullWidth
                            />
                            <Button
                                onClick={() => handleJoinVideoCall()}
                                variant='contained'
                                disabled={joining}
                                startIcon={joining ? <CircularProgress size={16} color="inherit" /> : null}
                                sx={{ whiteSpace: "nowrap" }}
                            >
                                Join
                            </Button>
                            <Button
                                onClick={() => {
                                    const code = createMeetingCode();
                                    setMeetingCode(code);
                                    handleJoinVideoCall(code);
                                }}
                                variant='outlined'
                                disabled={joining}
                                sx={{ whiteSpace: "nowrap" }}
                            >
                                New Meeting
                            </Button>
                        </Stack>

                        {error && (
                            <Alert severity="error" sx={{ mt: 1.5 }}>
                                {error}
                            </Alert>
                        )}
                    </div>
                </div>
                <div className='rightPanel'>
                    <img srcSet='/logo3.png' alt="NexusMeet illustration" />
                </div>
            </div>
        </>
    )
}

export default withAuth(HomeComponent)
