import React, { useContext, useEffect, useRef, useState } from "react";
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Dialog,
    DialogContent,
    DialogTitle,
    IconButton,
    Paper,
    Stack,
    Tooltip,
    Typography
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import BrushIcon from "@mui/icons-material/Brush";
import AutoFixNormalIcon from "@mui/icons-material/AutoFixNormal";
import DownloadIcon from "@mui/icons-material/Download";
import { AuthContext } from "../contexts/AuthContext";

const COLORS = ["#0f172a", "#4f46e5", "#ef4444", "#10b981", "#f59e0b"];

export default function WhiteboardPanel({
    open,
    onClose,
    socketRef,
    meetingCode,
    contextText = "",
    initialSnapshot = "",
    notes = "",
    onSnapshotChange,
    onNotesChange
}) {
    const { analyzeWhiteboard } = useContext(AuthContext);
    const canvasRef = useRef(null);
    const drawingRef = useRef(false);
    const lastPointRef = useRef(null);
    const strokesRef = useRef([]);

    const [color, setColor] = useState(COLORS[0]);
    const [size, setSize] = useState(3);
    const [eraser, setEraser] = useState(false);
    const [aiLoading, setAiLoading] = useState(false);
    const [aiError, setAiError] = useState("");
    const [hasDrawn, setHasDrawn] = useState(false);

    const drawStroke = (ctx, stroke) => {
        if (!ctx || !stroke) return;
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = stroke.eraser ? "#ffffff" : stroke.color;
        ctx.lineWidth = stroke.eraser ? Math.max(stroke.size * 4, 16) : stroke.size;
        ctx.beginPath();
        ctx.moveTo(stroke.x0, stroke.y0);
        ctx.lineTo(stroke.x1, stroke.y1);
        ctx.stroke();
        ctx.restore();
    };

    const resetCanvasWhite = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    };

    const replayStrokes = (strokes) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        resetCanvasWhite();
        strokes.forEach((s) => drawStroke(ctx, s));
        if (strokes.length > 0) setHasDrawn(true);
    };

    const captureSnapshot = () => {
        const canvas = canvasRef.current;
        if (!canvas || !onSnapshotChange) return "";
        const dataUrl = canvas.toDataURL("image/png");
        onSnapshotChange(dataUrl);
        return dataUrl;
    };

    useEffect(() => {
        if (!open) return;

        const timer = setTimeout(() => {
            if (strokesRef.current.length > 0) {
                replayStrokes(strokesRef.current);
            } else if (initialSnapshot) {
                const canvas = canvasRef.current;
                if (canvas) {
                    const img = new Image();
                    img.onload = () => {
                        resetCanvasWhite();
                        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
                        setHasDrawn(true);
                    };
                    img.src = initialSnapshot;
                }
            } else {
                resetCanvasWhite();
            }
        }, 60);

        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    useEffect(() => {
        const socket = socketRef?.current;
        if (!socket) return;

        const handleHistory = (history) => {
            if (Array.isArray(history)) {
                strokesRef.current = history;
                if (canvasRef.current) replayStrokes(history);
            }
        };

        const handleRemoteDraw = (stroke) => {
            strokesRef.current.push(stroke);
            const canvas = canvasRef.current;
            if (canvas) {
                drawStroke(canvas.getContext("2d"), stroke);
                setHasDrawn(true);
            }
        };

        const handleRemoteClear = () => {
            strokesRef.current = [];
            setHasDrawn(false);
            if (canvasRef.current) resetCanvasWhite();
            if (onSnapshotChange) onSnapshotChange("");
        };

        socket.on("whiteboard-history", handleHistory);
        socket.on("whiteboard-draw", handleRemoteDraw);
        socket.on("whiteboard-clear", handleRemoteClear);

        return () => {
            socket.off("whiteboard-history", handleHistory);
            socket.off("whiteboard-draw", handleRemoteDraw);
            socket.off("whiteboard-clear", handleRemoteClear);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [socketRef?.current]);

    const getCanvasCoords = (e) => {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        return {
            x: (clientX - rect.left) * scaleX,
            y: (clientY - rect.top) * scaleY
        };
    };

    const startDrawing = (e) => {
        drawingRef.current = true;
        lastPointRef.current = getCanvasCoords(e);
    };

    const moveDrawing = (e) => {
        if (!drawingRef.current || !lastPointRef.current) return;
        const pt = getCanvasCoords(e);
        const stroke = {
            x0: lastPointRef.current.x,
            y0: lastPointRef.current.y,
            x1: pt.x,
            y1: pt.y,
            color,
            size,
            eraser
        };

        drawStroke(canvasRef.current.getContext("2d"), stroke);
        strokesRef.current.push(stroke);
        lastPointRef.current = pt;
        setHasDrawn(true);

        if (socketRef?.current?.connected) {
            socketRef.current.emit("whiteboard-draw", stroke);
        }
    };

    const endDrawing = () => {
        if (!drawingRef.current) return;
        drawingRef.current = false;
        lastPointRef.current = null;
        captureSnapshot();
    };

    const handleClear = () => {
        strokesRef.current = [];
        setHasDrawn(false);
        resetCanvasWhite();
        if (onSnapshotChange) onSnapshotChange("");
        if (onNotesChange) onNotesChange("");
        if (socketRef?.current?.connected) {
            socketRef.current.emit("whiteboard-clear");
        }
    };

    const handleDownloadImage = () => {
        const dataUrl = captureSnapshot();
        if (!dataUrl) return;
        const link = document.createElement("a");
        link.href = dataUrl;
        link.download = `nexusmeet-whiteboard-${meetingCode || "board"}.png`;
        link.click();
    };

    const handleGenerateDiagramNotes = async () => {
        setAiError("");
        setAiLoading(true);
        try {
            const dataUrl = captureSnapshot();
            if (!dataUrl) return;
            const result = await analyzeWhiteboard({
                imageDataUrl: dataUrl,
                context: contextText,
                meetingCode,
                save: Boolean(localStorage.getItem("token"))
            });
            if (onNotesChange) onNotesChange(result.notes);
        } catch (err) {
            setAiError(err?.response?.data?.message || err?.message || "Failed to analyze whiteboard.");
        } finally {
            setAiLoading(false);
        }
    };

    return (
        <Dialog open={open} onClose={() => { captureSnapshot(); onClose(); }} maxWidth="lg" fullWidth>
            <DialogTitle sx={{ pb: 1 }}>
                <Stack direction="row" alignItems="center" justifyContent="space-between">
                    <Box>
                        <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                            Collaborative Whiteboard
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            Synced live with everyone in this room • Snapshots attach to your meeting summary
                        </Typography>
                    </Box>
                    <IconButton onClick={() => { captureSnapshot(); onClose(); }}>
                        <CloseIcon />
                    </IconButton>
                </Stack>
            </DialogTitle>

            <DialogContent dividers>
                <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 1.25 }}>
                            {COLORS.map((c) => (
                                <Box
                                    key={c}
                                    onClick={() => { setColor(c); setEraser(false); }}
                                    sx={{
                                        width: 24,
                                        height: 24,
                                        borderRadius: "50%",
                                        bgcolor: c,
                                        cursor: "pointer",
                                        border: !eraser && color === c ? "3px solid #6366f1" : "1px solid #cbd5e1",
                                        boxSizing: "border-box"
                                    }}
                                />
                            ))}

                            <Tooltip title="Pen">
                                <IconButton
                                    size="small"
                                    color={!eraser ? "primary" : "default"}
                                    onClick={() => setEraser(false)}
                                >
                                    <BrushIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>
                            <Tooltip title="Eraser">
                                <IconButton
                                    size="small"
                                    color={eraser ? "primary" : "default"}
                                    onClick={() => setEraser(true)}
                                >
                                    <AutoFixNormalIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>

                            <Stack direction="row" spacing={0.5} alignItems="center">
                                {[2, 4, 8].map((sz) => (
                                    <Button
                                        key={sz}
                                        size="small"
                                        variant={size === sz ? "contained" : "outlined"}
                                        sx={{ minWidth: 34, px: 0.75, py: 0.25 }}
                                        onClick={() => setSize(sz)}
                                    >
                                        {sz}px
                                    </Button>
                                ))}
                            </Stack>

                            <Box sx={{ flexGrow: 1 }} />

                            <Tooltip title="Download PNG">
                                <IconButton size="small" onClick={handleDownloadImage}>
                                    <DownloadIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>
                            <Button
                                size="small"
                                color="error"
                                variant="outlined"
                                startIcon={<DeleteOutlineIcon />}
                                onClick={handleClear}
                            >
                                Clear
                            </Button>
                        </Stack>

                        <Paper
                            variant="outlined"
                            sx={{
                                overflow: "hidden",
                                borderRadius: 2,
                                bgcolor: "#ffffff",
                                touchAction: "none"
                            }}
                        >
                            <canvas
                                ref={canvasRef}
                                width={1000}
                                height={560}
                                style={{ width: "100%", height: "auto", display: "block", cursor: eraser ? "cell" : "crosshair" }}
                                onMouseDown={startDrawing}
                                onMouseMove={moveDrawing}
                                onMouseUp={endDrawing}
                                onMouseLeave={endDrawing}
                                onTouchStart={startDrawing}
                                onTouchMove={moveDrawing}
                                onTouchEnd={endDrawing}
                            />
                        </Paper>
                    </Box>

                    <Box sx={{ width: { xs: "100%", md: 290 }, flexShrink: 0 }}>
                        <Button
                            fullWidth
                            variant="contained"
                            startIcon={aiLoading ? <CircularProgress size={16} color="inherit" /> : <AutoAwesomeIcon />}
                            onClick={handleGenerateDiagramNotes}
                            disabled={aiLoading || !hasDrawn}
                            sx={{ mb: 1.5 }}
                        >
                            {aiLoading ? "Analyzing..." : "AI Diagram Notes"}
                        </Button>

                        {aiError && (
                            <Alert severity="error" sx={{ mb: 1.5 }}>
                                {aiError}
                            </Alert>
                        )}

                        <Paper variant="outlined" sx={{ p: 1.5, bgcolor: "#f8fafc", minHeight: 220 }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>
                                Diagram Notes
                            </Typography>
                            {notes ? (
                                <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", lineHeight: 1.55 }}>
                                    {notes}
                                </Typography>
                            ) : (
                                <Typography variant="body2" color="text.secondary">
                                    Sketch a flowchart, wireframe, or architecture diagram and click <strong>AI Diagram Notes</strong> to turn it into structured notes.
                                </Typography>
                            )}
                        </Paper>
                    </Box>
                </Stack>
            </DialogContent>
        </Dialog>
    );
}
