import React, { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom';
import io from "socket.io-client";
import {
    Alert,
    Badge,
    Box,
    Button,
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
    LinearProgress,
    MenuItem,
    Paper,
    Select,
    Stack,
    Tab,
    Tabs,
    TextField,
    Tooltip,
    Typography
} from '@mui/material';
import VideocamIcon from '@mui/icons-material/Videocam';
import VideocamOffIcon from '@mui/icons-material/VideocamOff'
import CallEndIcon from '@mui/icons-material/CallEnd'
import MicIcon from '@mui/icons-material/Mic'
import MicOffIcon from '@mui/icons-material/MicOff'
import ScreenShareIcon from '@mui/icons-material/ScreenShare';
import StopScreenShareIcon from '@mui/icons-material/StopScreenShare'
import ChatIcon from '@mui/icons-material/Chat'
import ClosedCaptionIcon from '@mui/icons-material/ClosedCaption';
import ClosedCaptionOffIcon from '@mui/icons-material/ClosedCaptionOff';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CloseIcon from '@mui/icons-material/Close';
import SendIcon from '@mui/icons-material/Send';
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord';
import BoltIcon from '@mui/icons-material/Bolt';
import DrawIcon from '@mui/icons-material/Draw';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ChecklistIcon from '@mui/icons-material/Checklist';
import styles from "../styles/videoComponent.module.css";
import server from '../environment';
import { AuthContext } from '../contexts/AuthContext';
import SummaryView from '../components/SummaryView';
import TalkTimeCard, { computeLiveTalkTime } from '../components/TalkTimeCard';
import WhiteboardPanel from '../components/WhiteboardPanel';
import { MEETING_MODES } from '../utils/formatSummary';

const server_url = server;

const CAPTION_LANGUAGES = [
    "Off",
    "Spanish",
    "French",
    "Hindi",
    "German",
    "Portuguese",
    "Japanese",
    "Chinese (Simplified)",
    "Arabic"
];

var connections = {};

const peerConfigConnections = {
    "iceServers": [
        { "urls": "stun:stun.l.google.com:19302" }
    ]
}

const getSpeechRecognitionCtor = () => {
    if (typeof window === "undefined") return null;
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
};

export default function VideoMeetComponent() {

    const { url: meetingCode } = useParams();
    const navigate = useNavigate();
    const {
        summarizeMeeting,
        askMeeting,
        translateCaption,
        checkAgendaProgress
    } = useContext(AuthContext);

    var socketRef = useRef();
    let socketIdRef = useRef();
    let localVideoref = useRef();
    const recognitionRef = useRef(null);
    const transcribingRef = useRef(false);
    const usernameRef = useRef("");
    const targetLanguageRef = useRef("Off");
    const transcriptItemRefs = useRef({});

    let [videoAvailable, setVideoAvailable] = useState(true);
    let [audioAvailable, setAudioAvailable] = useState(true);
    let [video, setVideo] = useState([]);
    let [audio, setAudio] = useState();
    let [screen, setScreen] = useState();
    let [showModal, setModal] = useState(true);
    let [activeTab, setActiveTab] = useState("chat");
    let [screenAvailable, setScreenAvailable] = useState();

    let [messages, setMessages] = useState([]);
    let [message, setMessage] = useState("");
    let [newMessages, setNewMessages] = useState(0);

    let [askForUsername, setAskForUsername] = useState(true);
    let [username, setUsername] = useState("");

    const videoRef = useRef([]);
    let [videos, setVideos] = useState([]);

    // Live transcription & translation state
    const [speechSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));
    const [isTranscribing, setIsTranscribing] = useState(false);
    const [interimCaption, setInterimCaption] = useState("");
    const [transcript, setTranscript] = useState([]);
    const [manualNote, setManualNote] = useState("");
    const [speechError, setSpeechError] = useState("");
    const [targetLanguage, setTargetLanguage] = useState("Off");
    const [translations, setTranslations] = useState({});
    const [highlightIndex, setHighlightIndex] = useState(null);

    // Smart Agenda Tracker state
    const [agenda, setAgenda] = useState([]);
    const [agendaInput, setAgendaInput] = useState("");
    const [agendaLoading, setAgendaLoading] = useState(false);
    const [agendaError, setAgendaError] = useState("");
    const [agendaFocus, setAgendaFocus] = useState("");
    const [offTopicWarning, setOffTopicWarning] = useState("");

    // Collaborative Whiteboard state
    const [showWhiteboard, setShowWhiteboard] = useState(false);
    const [whiteboardSnapshot, setWhiteboardSnapshot] = useState("");
    const [whiteboardNotes, setWhiteboardNotes] = useState("");

    // AI Summary state
    const [meetingTitle, setMeetingTitle] = useState("");
    const [meetingMode, setMeetingMode] = useState("general");
    const [summary, setSummary] = useState(null);
    const [summaryMode, setSummaryMode] = useState("full");
    const [summaryLoading, setSummaryLoading] = useState(false);
    const [summaryError, setSummaryError] = useState("");
    const [summarySaved, setSummarySaved] = useState(false);

    // Ask the Meeting Q&A state
    const [askQuestion, setAskQuestion] = useState("");
    const [askAnswer, setAskAnswer] = useState("");
    const [askLoading, setAskLoading] = useState(false);
    const [askError, setAskError] = useState("");

    // Post-call summary dialog
    const [showEndDialog, setShowEndDialog] = useState(false);

    const isLoggedIn = Boolean(localStorage.getItem("token"));

    useEffect(() => {
        usernameRef.current = username;
    }, [username]);

    useEffect(() => {
        targetLanguageRef.current = targetLanguage;
        setTranslations({});
    }, [targetLanguage]);

    useEffect(() => {
        getPermissions();
        return () => {
            stopMediaAndSocket();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Chronologically combined timeline used by Replay Timeline & Talk-Time
    const combinedEntries = useMemo(() => {
        const list = [
            ...transcript.map((item) => ({
                speaker: item.speaker || "Participant",
                text: item.text,
                timestamp: item.timestamp || new Date().toISOString(),
                source: item.source || "speech"
            })),
            ...messages.map((msg) => ({
                speaker: msg.sender || "Participant",
                text: msg.data,
                timestamp: msg.timestamp || new Date().toISOString(),
                source: "chat"
            }))
        ];
        list.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
        return list;
    }, [transcript, messages]);

    const liveTalkTime = useMemo(() => computeLiveTalkTime(combinedEntries), [combinedEntries]);

    // Auto-scroll highlighted entry when jumping from Replay Timeline
    useEffect(() => {
        if (highlightIndex === null || activeTab !== "transcript") return;
        const timer = setTimeout(() => {
            const el = transcriptItemRefs.current[highlightIndex];
            if (el) {
                el.scrollIntoView({ behavior: "smooth", block: "center" });
            }
        }, 80);
        const clearTimer = setTimeout(() => setHighlightIndex(null), 4000);
        return () => {
            clearTimeout(timer);
            clearTimeout(clearTimer);
        };
    }, [highlightIndex, activeTab]);

    let getDislayMedia = () => {
        if (screen) {
            if (navigator.mediaDevices.getDisplayMedia) {
                navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
                    .then(getDislayMediaSuccess)
                    .then((stream) => { })
                    .catch((e) => console.log(e))
            }
        }
    }

    const getPermissions = async () => {
        try {
            const videoPermission = await navigator.mediaDevices.getUserMedia({ video: true });
            setVideoAvailable(Boolean(videoPermission));

            const audioPermission = await navigator.mediaDevices.getUserMedia({ audio: true });
            setAudioAvailable(Boolean(audioPermission));

            setScreenAvailable(Boolean(navigator.mediaDevices.getDisplayMedia));

            if (videoAvailable || audioAvailable) {
                const userMediaStream = await navigator.mediaDevices.getUserMedia({ video: videoAvailable, audio: audioAvailable });
                if (userMediaStream) {
                    window.localStream = userMediaStream;
                    if (localVideoref.current) {
                        localVideoref.current.srcObject = userMediaStream;
                    }
                }
            }
        } catch (error) {
            console.log(error);
        }
    };

    useEffect(() => {
        if (video !== undefined && audio !== undefined) {
            getUserMedia();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [video, audio]);

    let getMedia = () => {
        setVideo(videoAvailable);
        setAudio(audioAvailable);
        connectToSocketServer();
    }

    let getUserMediaSuccess = (stream) => {
        try {
            window.localStream.getTracks().forEach(track => track.stop())
        } catch (e) { console.log(e) }

        window.localStream = stream
        if (localVideoref.current) {
            localVideoref.current.srcObject = stream
        }

        for (let id in connections) {
            if (id === socketIdRef.current) continue

            connections[id].addStream(window.localStream)

            connections[id].createOffer().then((description) => {
                connections[id].setLocalDescription(description)
                    .then(() => {
                        socketRef.current.emit('signal', id, JSON.stringify({ 'sdp': connections[id].localDescription }))
                    })
                    .catch(e => console.log(e))
            })
        }

        stream.getTracks().forEach(track => track.onended = () => {
            setVideo(false);
            setAudio(false);

            try {
                let tracks = localVideoref.current.srcObject.getTracks()
                tracks.forEach(track => track.stop())
            } catch (e) { console.log(e) }

            let blackSilence = (...args) => new MediaStream([black(...args), silence()])
            window.localStream = blackSilence()
            if (localVideoref.current) {
                localVideoref.current.srcObject = window.localStream
            }

            for (let id in connections) {
                connections[id].addStream(window.localStream)

                connections[id].createOffer().then((description) => {
                    connections[id].setLocalDescription(description)
                        .then(() => {
                            socketRef.current.emit('signal', id, JSON.stringify({ 'sdp': connections[id].localDescription }))
                        })
                        .catch(e => console.log(e))
                })
            }
        })
    }

    let getUserMedia = () => {
        if ((video && videoAvailable) || (audio && audioAvailable)) {
            navigator.mediaDevices.getUserMedia({ video: video, audio: audio })
                .then(getUserMediaSuccess)
                .then((stream) => { })
                .catch((e) => console.log(e))
        } else {
            try {
                let tracks = localVideoref.current.srcObject.getTracks()
                tracks.forEach(track => track.stop())
            } catch (e) { }
        }
    }

    let getDislayMediaSuccess = (stream) => {
        try {
            window.localStream.getTracks().forEach(track => track.stop())
        } catch (e) { console.log(e) }

        window.localStream = stream
        if (localVideoref.current) {
            localVideoref.current.srcObject = stream
        }

        for (let id in connections) {
            if (id === socketIdRef.current) continue

            connections[id].addStream(window.localStream)

            connections[id].createOffer().then((description) => {
                connections[id].setLocalDescription(description)
                    .then(() => {
                        socketRef.current.emit('signal', id, JSON.stringify({ 'sdp': connections[id].localDescription }))
                    })
                    .catch(e => console.log(e))
            })
        }

        stream.getTracks().forEach(track => track.onended = () => {
            setScreen(false)

            try {
                let tracks = localVideoref.current.srcObject.getTracks()
                tracks.forEach(track => track.stop())
            } catch (e) { console.log(e) }

            let blackSilence = (...args) => new MediaStream([black(...args), silence()])
            window.localStream = blackSilence()
            if (localVideoref.current) {
                localVideoref.current.srcObject = window.localStream
            }

            getUserMedia()
        })
    }

    let gotMessageFromServer = (fromId, message) => {
        if (!connections[fromId]) return;
        let signal;
        try {
            signal = JSON.parse(message);
        } catch {
            return;
        }

        if (fromId !== socketIdRef.current) {
            if (signal.sdp) {
                connections[fromId].setRemoteDescription(new RTCSessionDescription(signal.sdp)).then(() => {
                    if (signal.sdp.type === 'offer') {
                        connections[fromId].createAnswer().then((description) => {
                            connections[fromId].setLocalDescription(description).then(() => {
                                socketRef.current.emit('signal', fromId, JSON.stringify({ 'sdp': connections[fromId].localDescription }))
                            }).catch(e => console.log(e))
                        }).catch(e => console.log(e))
                    }
                }).catch(e => console.log(e))
            }

            if (signal.ice) {
                connections[fromId].addIceCandidate(new RTCIceCandidate(signal.ice)).catch(e => console.log(e))
            }
        }
    }

    const maybeTranslateEntry = async (entry) => {
        const lang = targetLanguageRef.current;
        if (!lang || lang === "Off" || !entry?.text) return;
        const key = `${entry.timestamp}-${entry.speaker}-${entry.text.slice(0, 20)}`;
        try {
            const res = await translateCaption({ text: entry.text, targetLanguage: lang });
            if (res?.translatedText) {
                setTranslations((prev) => ({ ...prev, [key]: res.translatedText }));
            }
        } catch {
            // Silently skip failed individual caption translation
        }
    };

    let connectToSocketServer = () => {
        socketRef.current = io.connect(server_url, { secure: false })

        socketRef.current.on('signal', gotMessageFromServer)

        socketRef.current.on('connect', () => {
            socketRef.current.emit('join-call', String(meetingCode || "default").trim().toLowerCase())
            socketIdRef.current = socketRef.current.id

            socketRef.current.on('chat-message', addMessage)

            socketRef.current.on('transcript-history', (history) => {
                if (Array.isArray(history)) {
                    setTranscript(history);
                }
            });

            socketRef.current.on('transcript-entry', (entry) => {
                setTranscript((prev) => [...prev, entry]);
                maybeTranslateEntry(entry);
            });

            socketRef.current.on('agenda-updated', (updatedAgenda) => {
                if (Array.isArray(updatedAgenda)) {
                    setAgenda(updatedAgenda);
                }
            });

            socketRef.current.on('meeting-summary-shared', (sharedSummary) => {
                if (sharedSummary) {
                    setSummary(sharedSummary);
                    setSummaryMode("full");
                }
            });

            socketRef.current.on('user-left', (id) => {
                setVideos((videos) => videos.filter((video) => video.socketId !== id))
            })

            socketRef.current.on('user-joined', (id, clients) => {
                clients.forEach((socketListId) => {

                    connections[socketListId] = new RTCPeerConnection(peerConfigConnections)
                    connections[socketListId].onicecandidate = function (event) {
                        if (event.candidate != null) {
                            socketRef.current.emit('signal', socketListId, JSON.stringify({ 'ice': event.candidate }))
                        }
                    }

                    connections[socketListId].onaddstream = (event) => {
                        let videoExists = videoRef.current.find(video => video.socketId === socketListId);

                        if (videoExists) {
                            setVideos(videos => {
                                const updatedVideos = videos.map(video =>
                                    video.socketId === socketListId ? { ...video, stream: event.stream } : video
                                );
                                videoRef.current = updatedVideos;
                                return updatedVideos;
                            });
                        } else {
                            let newVideo = {
                                socketId: socketListId,
                                stream: event.stream,
                                autoplay: true,
                                playsinline: true
                            };

                            setVideos(videos => {
                                const updatedVideos = [...videos, newVideo];
                                videoRef.current = updatedVideos;
                                return updatedVideos;
                            });
                        }
                    };

                    if (window.localStream !== undefined && window.localStream !== null) {
                        connections[socketListId].addStream(window.localStream)
                    } else {
                        let blackSilence = (...args) => new MediaStream([black(...args), silence()])
                        window.localStream = blackSilence()
                        connections[socketListId].addStream(window.localStream)
                    }
                })

                if (id === socketIdRef.current) {
                    for (let id2 in connections) {
                        if (id2 === socketIdRef.current) continue

                        try {
                            connections[id2].addStream(window.localStream)
                        } catch (e) { }

                        connections[id2].createOffer().then((description) => {
                            connections[id2].setLocalDescription(description)
                                .then(() => {
                                    socketRef.current.emit('signal', id2, JSON.stringify({ 'sdp': connections[id2].localDescription }))
                                })
                                .catch(e => console.log(e))
                        })
                    }
                }
            })
        })
    }

    let silence = () => {
        let ctx = new AudioContext()
        let oscillator = ctx.createOscillator()
        let dst = oscillator.connect(ctx.createMediaStreamDestination())
        oscillator.start()
        ctx.resume()
        return Object.assign(dst.stream.getAudioTracks()[0], { enabled: false })
    }
    let black = ({ width = 640, height = 480 } = {}) => {
        let canvas = Object.assign(document.createElement("canvas"), { width, height })
        canvas.getContext('2d').fillRect(0, 0, width, height)
        let stream = canvas.captureStream()
        return Object.assign(stream.getVideoTracks()[0], { enabled: false })
    }

    // --- Live Speech Transcription (Web Speech API) ---
    const emitTranscriptEntry = (text, source = "speech") => {
        const cleanText = String(text || "").trim();
        if (!cleanText) return;
        const entry = {
            speaker: usernameRef.current || "Participant",
            text: cleanText,
            timestamp: new Date().toISOString(),
            source
        };
        if (socketRef.current && socketRef.current.connected) {
            socketRef.current.emit("transcript-entry", entry);
        } else {
            setTranscript((prev) => [...prev, entry]);
            maybeTranslateEntry(entry);
        }
    };

    const startTranscription = () => {
        const SpeechRecognition = getSpeechRecognitionCtor();
        if (!SpeechRecognition) {
            setSpeechError("Live captions aren't supported in this browser. Try Chrome or Edge, or add notes manually below.");
            return;
        }
        setSpeechError("");

        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = "en-US";

        recognition.onresult = (event) => {
            let interim = "";
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const result = event.results[i];
                const chunk = result[0]?.transcript || "";
                if (result.isFinal) {
                    emitTranscriptEntry(chunk, "speech");
                } else {
                    interim += chunk;
                }
            }
            setInterimCaption(interim.trim());
        };

        recognition.onerror = (event) => {
            if (event.error === "not-allowed" || event.error === "service-not-allowed") {
                setSpeechError("Microphone permission for live captions was denied.");
                transcribingRef.current = false;
                setIsTranscribing(false);
                setInterimCaption("");
            } else if (event.error !== "no-speech" && event.error !== "aborted") {
                setSpeechError(`Caption error: ${event.error}`);
            }
        };

        recognition.onend = () => {
            setInterimCaption("");
            if (transcribingRef.current) {
                try {
                    recognition.start();
                } catch {
                    // Ignore restart race conditions
                }
            }
        };

        recognitionRef.current = recognition;
        transcribingRef.current = true;
        setIsTranscribing(true);

        try {
            recognition.start();
        } catch {
            setSpeechError("Could not start live captions.");
            transcribingRef.current = false;
            setIsTranscribing(false);
        }
    };

    const stopTranscription = () => {
        transcribingRef.current = false;
        setIsTranscribing(false);
        setInterimCaption("");
        if (recognitionRef.current) {
            try {
                recognitionRef.current.stop();
            } catch {
                // Ignore stop errors
            }
            recognitionRef.current = null;
        }
    };

    const toggleTranscription = () => {
        if (isTranscribing) {
            stopTranscription();
        } else {
            startTranscription();
        }
    };

    const handleAddManualNote = () => {
        if (!manualNote.trim()) return;
        emitTranscriptEntry(manualNote, "manual");
        setManualNote("");
    };

    // --- Smart Agenda Tracker ---
    const syncAgenda = (nextItems) => {
        setAgenda(nextItems);
        if (socketRef.current && socketRef.current.connected) {
            socketRef.current.emit("agenda-update", nextItems);
        }
    };

    const handleAddAgendaItems = () => {
        const lines = agendaInput
            .split("\n")
            .map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim())
            .filter(Boolean);
        if (lines.length === 0) return;

        const newItems = lines.map((text, idx) => ({
            id: `ag-${Date.now()}-${idx}`,
            text,
            completed: false,
            note: ""
        }));
        syncAgenda([...agenda, ...newItems]);
        setAgendaInput("");
    };

    const handleToggleAgendaItem = (id) => {
        syncAgenda(
            agenda.map((item) =>
                item.id === id ? { ...item, completed: !item.completed } : item
            )
        );
    };

    const handleRemoveAgendaItem = (id) => {
        syncAgenda(agenda.filter((item) => item.id !== id));
    };

    const handleCheckAgendaAI = async () => {
        setAgendaError("");
        setAgendaLoading(true);
        try {
            const res = await checkAgendaProgress({ agenda, transcript, messages });
            const statusById = new Map((res.items || []).map((it) => [it.id, it]));
            const merged = agenda.map((item) => {
                const match = statusById.get(item.id);
                if (!match) return item;
                return {
                    ...item,
                    completed: Boolean(item.completed || match.completed),
                    note: match.note || item.note
                };
            });
            syncAgenda(merged);
            setAgendaFocus(res.currentFocus || "");
            setOffTopicWarning(res.offTopicWarning || "");
        } catch (err) {
            setAgendaError(err?.response?.data?.message || err?.message || "Failed to check agenda progress.");
        } finally {
            setAgendaLoading(false);
        }
    };

    // --- AI Summarizer & Q&A ---
    const handleGenerateSummary = async (mode = "full") => {
        setSummaryError("");
        setSummarySaved(false);
        setSummaryLoading(true);
        setSummaryMode(mode);

        try {
            const result = await summarizeMeeting({
                meetingCode: meetingCode || "meeting",
                transcript,
                messages,
                mode,
                meetingMode,
                agenda,
                whiteboardSnapshot,
                whiteboardNotes,
                save: mode === "full" && isLoggedIn,
                title: meetingTitle
            });
            setSummary(result.summary);
            setSummarySaved(Boolean(result.saved));

            if (mode === "full" && socketRef.current && socketRef.current.connected) {
                socketRef.current.emit("meeting-summary-shared", result.summary);
            }
        } catch (err) {
            const msg = err?.response?.data?.message || err?.message || "Failed to generate summary.";
            setSummaryError(msg);
        } finally {
            setSummaryLoading(false);
        }
    };

    const handleAskMeeting = async () => {
        if (!askQuestion.trim()) return;
        setAskError("");
        setAskAnswer("");
        setAskLoading(true);

        try {
            const result = await askMeeting({
                transcript,
                messages,
                question: askQuestion
            });
            setAskAnswer(result.answer);
        } catch (err) {
            setAskError(err?.response?.data?.message || err?.message || "Could not answer that question.");
        } finally {
            setAskLoading(false);
        }
    };

    const handleJumpToTranscript = (entryIdx) => {
        setShowEndDialog(false);
        setModal(true);
        setActiveTab("transcript");
        setHighlightIndex(entryIdx);
    };

    let handleVideo = () => setVideo(!video);
    let handleAudio = () => setAudio(!audio);

    useEffect(() => {
        if (screen !== undefined) {
            getDislayMedia();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [screen]);

    let handleScreen = () => setScreen(!screen);

    const stopMediaAndSocket = () => {
        stopTranscription();
        try {
            if (localVideoref.current && localVideoref.current.srcObject) {
                localVideoref.current.srcObject.getTracks().forEach(track => track.stop());
            }
        } catch (e) { }
        try {
            for (const id in connections) {
                try {
                    connections[id].close();
                } catch { }
                delete connections[id];
            }
        } catch (e) { }
        try {
            if (socketRef.current) {
                socketRef.current.disconnect();
            }
        } catch (e) { }
    };

    let handleEndCall = () => {
        stopMediaAndSocket();
        if (transcript.length > 0 || messages.length > 0 || summary || whiteboardNotes) {
            setShowEndDialog(true);
        } else {
            navigate(isLoggedIn ? "/home" : "/");
        }
    }

    let handleMessage = (e) => setMessage(e.target.value);

    const addMessage = (data, sender, socketIdSender) => {
        setMessages((prevMessages) => [
            ...prevMessages,
            { sender: sender, data: data, timestamp: new Date().toISOString() }
        ]);
        if (socketIdSender !== socketIdRef.current) {
            setNewMessages((prevNewMessages) => prevNewMessages + 1);
        }
    };

    let sendMessage = () => {
        if (!message.trim()) return;
        socketRef.current.emit('chat-message', message, username || "Participant");
        setMessage("");
    }

    let openPanelTab = (tab) => {
        if (showModal && activeTab === tab) {
            setModal(false);
        } else {
            setModal(true);
            setActiveTab(tab);
            if (tab === "chat") setNewMessages(0);
        }
    };

    let connect = () => {
        if (!username.trim()) {
            setUsername("Guest");
        }
        setAskForUsername(false);
        getMedia();
    }

    const formatTime = (iso) => {
        if (!iso) return "";
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return "";
        return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    };

    const totalCapturedCount = transcript.length + messages.length;
    const completedAgendaCount = agenda.filter((a) => a.completed).length;
    const agendaPct = agenda.length ? Math.round((completedAgendaCount / agenda.length) * 100) : 0;

    // Latest translated line for floating caption bar
    const latestEntry = transcript[transcript.length - 1];
    const latestKey = latestEntry ? `${latestEntry.timestamp}-${latestEntry.speaker}-${latestEntry.text.slice(0, 20)}` : "";
    const latestTranslated = targetLanguage !== "Off" && latestKey ? translations[latestKey] : "";

    return (
        <div>

            {askForUsername === true ?

                <Box sx={{ maxWidth: 680, mx: "auto", mt: 4, p: 3, textAlign: "center" }}>
                    <Typography variant="h4" sx={{ fontWeight: 700, mb: 1 }}>
                        Enter into Lobby
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                        Meeting code: <strong>{meetingCode}</strong>
                    </Typography>
                    <Stack direction="row" spacing={1.5} justifyContent="center" sx={{ mb: 3 }}>
                        <TextField
                            id="outlined-basic"
                            label="Your name"
                            value={username}
                            onChange={e => setUsername(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") connect();
                            }}
                            variant="outlined"
                        />
                        <Button variant="contained" onClick={connect}>Connect</Button>
                    </Stack>

                    <div>
                        <video ref={localVideoref} autoPlay muted style={{ width: "100%", maxWidth: 520, borderRadius: 12, background: "#0f172a" }}></video>
                    </div>
                </Box> :


                <div className={styles.meetVideoContainer}>

                    {showModal && (
                        <div className={styles.chatRoom}>
                            <div className={styles.chatContainer}>
                                <Stack direction="row" alignItems="center" justifyContent="space-between">
                                    <Tabs
                                        value={activeTab}
                                        onChange={(_, val) => {
                                            setActiveTab(val);
                                            if (val === "chat") setNewMessages(0);
                                        }}
                                        variant="fullWidth"
                                        sx={{ minHeight: 38, flex: 1 }}
                                    >
                                        <Tab value="chat" label="Chat" sx={{ minHeight: 38, py: 0.5, px: 0.5, minWidth: 0, fontSize: "0.73rem" }} />
                                        <Tab value="transcript" label="Transcript" sx={{ minHeight: 38, py: 0.5, px: 0.5, minWidth: 0, fontSize: "0.73rem" }} />
                                        <Tab value="agenda" label={`Agenda${agenda.length ? ` ${completedAgendaCount}/${agenda.length}` : ""}`} sx={{ minHeight: 38, py: 0.5, px: 0.5, minWidth: 0, fontSize: "0.73rem" }} />
                                        <Tab
                                            value="summary"
                                            icon={<AutoAwesomeIcon sx={{ fontSize: 13 }} />}
                                            iconPosition="start"
                                            label="AI"
                                            sx={{ minHeight: 38, py: 0.5, px: 0.5, minWidth: 0, fontSize: "0.73rem" }}
                                        />
                                    </Tabs>
                                    <IconButton size="small" onClick={() => setModal(false)} sx={{ ml: 0.25 }}>
                                        <CloseIcon fontSize="small" />
                                    </IconButton>
                                </Stack>
                                <Divider />

                                {/* TAB: CHAT */}
                                {activeTab === "chat" && (
                                    <>
                                        <div className={styles.chattingDisplay}>
                                            {messages.length !== 0 ? messages.map((item, index) => (
                                                <Box key={index} sx={{ mb: 1.5 }}>
                                                    <Stack direction="row" spacing={1} alignItems="baseline">
                                                        <Typography variant="caption" sx={{ fontWeight: 700 }}>
                                                            {item.sender || "Participant"}
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            {formatTime(item.timestamp)}
                                                        </Typography>
                                                    </Stack>
                                                    <Typography variant="body2">{item.data}</Typography>
                                                </Box>
                                            )) : (
                                                <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                                                    No messages yet.
                                                </Typography>
                                            )}
                                        </div>

                                        <div className={styles.chattingArea}>
                                            <TextField
                                                fullWidth
                                                size="small"
                                                value={message}
                                                onChange={handleMessage}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter") sendMessage();
                                                }}
                                                label="Enter your chat"
                                                variant="outlined"
                                            />
                                            <Button variant='contained' onClick={sendMessage}>Send</Button>
                                        </div>
                                    </>
                                )}

                                {/* TAB: TRANSCRIPT + LIVE TRANSLATION + TALK-TIME */}
                                {activeTab === "transcript" && (
                                    <>
                                        <Box sx={{ py: 1 }}>
                                            <Stack direction="row" spacing={1} alignItems="center">
                                                <Button
                                                    size="small"
                                                    variant={isTranscribing ? "contained" : "outlined"}
                                                    color={isTranscribing ? "error" : "primary"}
                                                    startIcon={isTranscribing ? <FiberManualRecordIcon sx={{ fontSize: 12 }} /> : <ClosedCaptionIcon />}
                                                    onClick={toggleTranscription}
                                                    disabled={!speechSupported}
                                                >
                                                    {isTranscribing ? "Stop" : "Captions"}
                                                </Button>
                                                <FormControl size="small" sx={{ minWidth: 128, flexGrow: 1 }}>
                                                    <InputLabel id="translate-lang-label">Translate</InputLabel>
                                                    <Select
                                                        labelId="translate-lang-label"
                                                        value={targetLanguage}
                                                        label="Translate"
                                                        onChange={(e) => setTargetLanguage(e.target.value)}
                                                    >
                                                        {CAPTION_LANGUAGES.map((lang) => (
                                                            <MenuItem key={lang} value={lang}>{lang}</MenuItem>
                                                        ))}
                                                    </Select>
                                                </FormControl>
                                            </Stack>
                                            {!speechSupported && (
                                                <Alert severity="info" sx={{ mt: 1, py: 0 }}>
                                                    Speech recognition isn't available in this browser. Add notes manually below.
                                                </Alert>
                                            )}
                                            {speechError && (
                                                <Alert severity="warning" sx={{ mt: 1, py: 0 }}>
                                                    {speechError}
                                                </Alert>
                                            )}
                                        </Box>

                                        <div className={styles.panelContent}>
                                            {liveTalkTime.length > 0 && (
                                                <Box sx={{ mb: 1.5 }}>
                                                    <TalkTimeCard stats={liveTalkTime} />
                                                </Box>
                                            )}

                                            {combinedEntries.length === 0 ? (
                                                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                                                    No transcript yet. Start live captions, send a chat message, or add a note below.
                                                </Typography>
                                            ) : (
                                                combinedEntries.map((entry, idx) => {
                                                    const tKey = `${entry.timestamp}-${entry.speaker}-${entry.text.slice(0, 20)}`;
                                                    const translated = translations[tKey];
                                                    const isHighlighted = highlightIndex === idx;
                                                    return (
                                                        <Box
                                                            key={idx}
                                                            ref={(el) => { transcriptItemRefs.current[idx] = el; }}
                                                            sx={{
                                                                mb: 1,
                                                                p: 0.75,
                                                                borderRadius: 1,
                                                                transition: "background-color 0.25s ease",
                                                                bgcolor: isHighlighted ? "#e0e7ff" : "transparent",
                                                                borderLeft: isHighlighted ? "3px solid #4f46e5" : "3px solid transparent"
                                                            }}
                                                        >
                                                            <Stack direction="row" spacing={0.75} alignItems="center">
                                                                <Typography variant="caption" sx={{ fontWeight: 700 }}>
                                                                    {entry.speaker}
                                                                </Typography>
                                                                <Typography variant="caption" color="text.secondary">
                                                                    {formatTime(entry.timestamp)}
                                                                </Typography>
                                                                {entry.source !== "speech" && (
                                                                    <Chip
                                                                        size="small"
                                                                        label={entry.source}
                                                                        sx={{ height: 17, fontSize: "0.62rem" }}
                                                                    />
                                                                )}
                                                            </Stack>
                                                            <Typography variant="body2">{entry.text}</Typography>
                                                            {translated && (
                                                                <Typography variant="caption" sx={{ display: "block", color: "#4338ca", fontStyle: "italic", mt: 0.2 }}>
                                                                    → {translated}
                                                                </Typography>
                                                            )}
                                                        </Box>
                                                    );
                                                })
                                            )}
                                            {interimCaption && (
                                                <Typography variant="body2" color="text.secondary" sx={{ fontStyle: "italic", mt: 1, px: 0.75 }}>
                                                    {username || "You"}: {interimCaption}...
                                                </Typography>
                                            )}
                                        </div>

                                        <div className={styles.chattingArea}>
                                            <TextField
                                                fullWidth
                                                size="small"
                                                value={manualNote}
                                                onChange={(e) => setManualNote(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter") handleAddManualNote();
                                                }}
                                                label="Add transcript line / note"
                                                variant="outlined"
                                            />
                                            <Button variant="outlined" onClick={handleAddManualNote}>Add</Button>
                                        </div>
                                    </>
                                )}

                                {/* TAB: SMART AGENDA TRACKER */}
                                {activeTab === "agenda" && (
                                    <div className={styles.panelContent}>
                                        <Stack spacing={1.25}>
                                            <TextField
                                                size="small"
                                                multiline
                                                minRows={2}
                                                maxRows={4}
                                                value={agendaInput}
                                                onChange={(e) => setAgendaInput(e.target.value)}
                                                placeholder={"Add agenda items (one per line):\nBudget review\nLaunch timeline\nNext steps"}
                                                fullWidth
                                            />
                                            <Stack direction="row" spacing={1}>
                                                <Button
                                                    variant="outlined"
                                                    size="small"
                                                    onClick={handleAddAgendaItems}
                                                    disabled={!agendaInput.trim()}
                                                >
                                                    Add Items
                                                </Button>
                                                <Button
                                                    variant="contained"
                                                    size="small"
                                                    startIcon={agendaLoading ? <CircularProgress size={14} color="inherit" /> : <AutoAwesomeIcon />}
                                                    onClick={handleCheckAgendaAI}
                                                    disabled={agendaLoading || agenda.length === 0 || totalCapturedCount === 0}
                                                    sx={{ ml: "auto" }}
                                                >
                                                    AI Check Progress
                                                </Button>
                                            </Stack>

                                            {agendaError && <Alert severity="error" sx={{ py: 0 }}>{agendaError}</Alert>}
                                            {offTopicWarning && (
                                                <Alert severity="warning" sx={{ py: 0.25 }}>
                                                    <strong>Heads up:</strong> {offTopicWarning}
                                                </Alert>
                                            )}
                                            {agendaFocus && (
                                                <Chip size="small" color="info" variant="outlined" label={`Now discussing: ${agendaFocus}`} />
                                            )}

                                            {agenda.length > 0 && (
                                                <Box>
                                                    <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.4 }}>
                                                        <Typography variant="caption" sx={{ fontWeight: 700 }}>
                                                            Agenda Progress
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            {completedAgendaCount}/{agenda.length} ({agendaPct}%)
                                                        </Typography>
                                                    </Stack>
                                                    <LinearProgress variant="determinate" value={agendaPct} sx={{ height: 6, borderRadius: 3 }} />
                                                </Box>
                                            )}

                                            {agenda.length === 0 ? (
                                                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                                                    Paste your meeting agenda above. Everyone in the room sees updates live, and AI can auto-check covered topics.
                                                </Typography>
                                            ) : (
                                                <Stack spacing={0.75}>
                                                    {agenda.map((item) => (
                                                        <Paper
                                                            key={item.id}
                                                            variant="outlined"
                                                            sx={{ p: 0.75, bgcolor: item.completed ? "#f0fdf4" : "#ffffff" }}
                                                        >
                                                            <Stack direction="row" alignItems="flex-start" spacing={0.5}>
                                                                <Checkbox
                                                                    size="small"
                                                                    checked={Boolean(item.completed)}
                                                                    onChange={() => handleToggleAgendaItem(item.id)}
                                                                    sx={{ p: 0.25 }}
                                                                />
                                                                <Box sx={{ flex: 1, minWidth: 0 }}>
                                                                    <Typography
                                                                        variant="body2"
                                                                        sx={{
                                                                            textDecoration: item.completed ? "line-through" : "none",
                                                                            color: item.completed ? "text.secondary" : "text.primary"
                                                                        }}
                                                                    >
                                                                        {item.text}
                                                                    </Typography>
                                                                    {item.note && (
                                                                        <Typography variant="caption" color="text.secondary">
                                                                            {item.note}
                                                                        </Typography>
                                                                    )}
                                                                </Box>
                                                                <IconButton size="small" onClick={() => handleRemoveAgendaItem(item.id)}>
                                                                    <DeleteOutlineIcon fontSize="small" />
                                                                </IconButton>
                                                            </Stack>
                                                        </Paper>
                                                    ))}
                                                </Stack>
                                            )}
                                        </Stack>
                                    </div>
                                )}

                                {/* TAB: AI SUMMARY + MODES + TIMELINE + ASK */}
                                {activeTab === "summary" && (
                                    <div className={styles.panelContent}>
                                        <Stack spacing={1.15} sx={{ mb: 1.5 }}>
                                            <Typography variant="caption" color="text.secondary">
                                                Captured: <strong>{transcript.length}</strong> transcript • <strong>{messages.length}</strong> chat{whiteboardNotes ? " • Whiteboard notes attached" : ""}
                                            </Typography>

                                            <TextField
                                                size="small"
                                                label="Meeting title (optional)"
                                                value={meetingTitle}
                                                onChange={(e) => setMeetingTitle(e.target.value)}
                                                fullWidth
                                            />

                                            <Box>
                                                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.5 }}>
                                                    Summary Mode
                                                </Typography>
                                                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                                                    {MEETING_MODES.map((m) => (
                                                        <Chip
                                                            key={m.value}
                                                            size="small"
                                                            label={m.label}
                                                            color={meetingMode === m.value ? "primary" : "default"}
                                                            variant={meetingMode === m.value ? "filled" : "outlined"}
                                                            onClick={() => setMeetingMode(m.value)}
                                                        />
                                                    ))}
                                                </Stack>
                                            </Box>

                                            <Stack direction="row" spacing={1}>
                                                <Button
                                                    fullWidth
                                                    variant="contained"
                                                    startIcon={summaryLoading && summaryMode === "full" ? <CircularProgress size={16} color="inherit" /> : <AutoAwesomeIcon />}
                                                    onClick={() => handleGenerateSummary("full")}
                                                    disabled={summaryLoading || totalCapturedCount === 0}
                                                >
                                                    Summarize
                                                </Button>
                                                <Button
                                                    fullWidth
                                                    variant="outlined"
                                                    startIcon={summaryLoading && summaryMode === "catchup" ? <CircularProgress size={16} color="inherit" /> : <BoltIcon />}
                                                    onClick={() => handleGenerateSummary("catchup")}
                                                    disabled={summaryLoading || totalCapturedCount === 0}
                                                >
                                                    Catch Me Up
                                                </Button>
                                            </Stack>

                                            {!isLoggedIn && (
                                                <Typography variant="caption" color="text.secondary">
                                                    Guest mode: copy & download summaries. Log in to save to History, Action Board & Brain.
                                                </Typography>
                                            )}

                                            {summarySaved && (
                                                <Alert severity="success" sx={{ py: 0 }}>
                                                    Saved to History, Action Board & Brain!
                                                </Alert>
                                            )}
                                            {summaryError && (
                                                <Alert severity="error" sx={{ py: 0.5 }}>
                                                    {summaryError}
                                                </Alert>
                                            )}
                                        </Stack>

                                        {summary ? (
                                            <Paper variant="outlined" sx={{ p: 1.25, mb: 2 }}>
                                                <SummaryView
                                                    summary={summary}
                                                    meetingCode={meetingCode}
                                                    title={meetingTitle}
                                                    badgeLabel={summaryMode === "catchup" ? "Catch Me Up" : "Full Summary"}
                                                    talkTime={liveTalkTime}
                                                    agenda={agenda}
                                                    whiteboardSnapshot={whiteboardSnapshot}
                                                    whiteboardNotes={whiteboardNotes}
                                                    onJumpToTranscript={handleJumpToTranscript}
                                                />
                                            </Paper>
                                        ) : (
                                            !summaryLoading && (
                                                <Paper variant="outlined" sx={{ p: 1.25, mb: 2, bgcolor: "#f8fafc" }}>
                                                    <Typography variant="body2" color="text.secondary">
                                                        Pick a mode above and click <strong>Summarize</strong> for structured notes, clickable replay timeline, decisions, and action items.
                                                    </Typography>
                                                </Paper>
                                            )
                                        )}

                                        <Divider sx={{ my: 1.5 }} />
                                        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>
                                            Ask the Meeting
                                        </Typography>
                                        <Stack direction="row" spacing={1}>
                                            <TextField
                                                fullWidth
                                                size="small"
                                                value={askQuestion}
                                                onChange={(e) => setAskQuestion(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter") handleAskMeeting();
                                                }}
                                                placeholder="e.g. What deadline did we agree on?"
                                            />
                                            <IconButton
                                                color="primary"
                                                onClick={handleAskMeeting}
                                                disabled={askLoading || totalCapturedCount === 0 || !askQuestion.trim()}
                                            >
                                                {askLoading ? <CircularProgress size={18} /> : <SendIcon />}
                                            </IconButton>
                                        </Stack>
                                        {askError && (
                                            <Alert severity="error" sx={{ mt: 1, py: 0 }}>
                                                {askError}
                                            </Alert>
                                        )}
                                        {askAnswer && (
                                            <Paper variant="outlined" sx={{ p: 1.25, mt: 1, bgcolor: "#f0f9ff" }}>
                                                <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                                                    {askAnswer}
                                                </Typography>
                                            </Paper>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {(isTranscribing && interimCaption) ? (
                        <div className={styles.liveCaptionBar}>
                            <strong>{username || "You"}:</strong> {interimCaption}
                        </div>
                    ) : latestTranslated ? (
                        <div className={styles.liveCaptionBar}>
                            <strong>{latestEntry.speaker} ({targetLanguage}):</strong> {latestTranslated}
                        </div>
                    ) : null}

                    <div className={styles.buttonContainers}>
                        <Tooltip title={video ? "Turn off camera" : "Turn on camera"}>
                            <IconButton onClick={handleVideo} style={{ color: "white" }}>
                                {(video === true) ? <VideocamIcon /> : <VideocamOffIcon />}
                            </IconButton>
                        </Tooltip>
                        <Tooltip title="End call">
                            <IconButton onClick={handleEndCall} style={{ color: "#ef4444" }}>
                                <CallEndIcon />
                            </IconButton>
                        </Tooltip>
                        <Tooltip title={audio ? "Mute mic" : "Unmute mic"}>
                            <IconButton onClick={handleAudio} style={{ color: "white" }}>
                                {audio === true ? <MicIcon /> : <MicOffIcon />}
                            </IconButton>
                        </Tooltip>

                        {screenAvailable === true && (
                            <Tooltip title="Share screen">
                                <IconButton onClick={handleScreen} style={{ color: "white" }}>
                                    {screen === true ? <ScreenShareIcon /> : <StopScreenShareIcon />}
                                </IconButton>
                            </Tooltip>
                        )}

                        <Tooltip title={isTranscribing ? "Stop live captions" : "Start live captions"}>
                            <IconButton
                                onClick={toggleTranscription}
                                style={{ color: isTranscribing ? "#f87171" : "white" }}
                            >
                                {isTranscribing ? <ClosedCaptionIcon /> : <ClosedCaptionOffIcon />}
                            </IconButton>
                        </Tooltip>

                        <Tooltip title="Collaborative Whiteboard">
                            <IconButton
                                onClick={() => setShowWhiteboard(true)}
                                style={{ color: showWhiteboard ? "#a5b4fc" : "white" }}
                            >
                                <DrawIcon />
                            </IconButton>
                        </Tooltip>

                        <Tooltip title="Smart Agenda">
                            <IconButton
                                onClick={() => openPanelTab("agenda")}
                                style={{ color: showModal && activeTab === "agenda" ? "#a5b4fc" : "white" }}
                            >
                                <ChecklistIcon />
                            </IconButton>
                        </Tooltip>

                        <Tooltip title="Chat">
                            <Badge badgeContent={newMessages} max={999} color='warning'>
                                <IconButton onClick={() => openPanelTab("chat")} style={{ color: "white" }}>
                                    <ChatIcon />
                                </IconButton>
                            </Badge>
                        </Tooltip>

                        <Tooltip title="AI Meeting Summary">
                            <IconButton
                                onClick={() => openPanelTab("summary")}
                                style={{ color: showModal && activeTab === "summary" ? "#a5b4fc" : "#fde047" }}
                            >
                                <AutoAwesomeIcon />
                            </IconButton>
                        </Tooltip>
                    </div>

                    <video className={styles.meetUserVideo} ref={localVideoref} autoPlay muted></video>

                    <div className={styles.conferenceView}>
                        {videos.map((video) => (
                            <div key={video.socketId}>
                                <video
                                    data-socket={video.socketId}
                                    ref={ref => {
                                        if (ref && video.stream) {
                                            ref.srcObject = video.stream;
                                        }
                                    }}
                                    autoPlay
                                >
                                </video>
                            </div>
                        ))}
                    </div>

                    <WhiteboardPanel
                        open={showWhiteboard}
                        onClose={() => setShowWhiteboard(false)}
                        socketRef={socketRef}
                        meetingCode={meetingCode}
                        contextText={meetingTitle || combinedEntries.slice(-10).map((e) => e.text).join(" ")}
                        initialSnapshot={whiteboardSnapshot}
                        notes={whiteboardNotes}
                        onSnapshotChange={setWhiteboardSnapshot}
                        onNotesChange={setWhiteboardNotes}
                    />

                    <Dialog open={showEndDialog} maxWidth="md" fullWidth onClose={() => navigate(isLoggedIn ? "/home" : "/")}>
                        <DialogTitle>
                            Meeting Ended — AI Summary
                        </DialogTitle>
                        <DialogContent dividers>
                            <Stack spacing={2}>
                                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                                    <TextField
                                        size="small"
                                        label="Meeting title (optional)"
                                        value={meetingTitle}
                                        onChange={(e) => setMeetingTitle(e.target.value)}
                                        fullWidth
                                    />
                                    <FormControl size="small" sx={{ minWidth: 160 }}>
                                        <InputLabel>Mode</InputLabel>
                                        <Select
                                            value={meetingMode}
                                            label="Mode"
                                            onChange={(e) => setMeetingMode(e.target.value)}
                                        >
                                            {MEETING_MODES.map((m) => (
                                                <MenuItem key={m.value} value={m.value}>{m.label}</MenuItem>
                                            ))}
                                        </Select>
                                    </FormControl>
                                </Stack>

                                {summaryError && <Alert severity="error">{summaryError}</Alert>}
                                {summarySaved && <Alert severity="success">Saved to History, Action Board & Brain.</Alert>}
                                {summary ? (
                                    <SummaryView
                                        summary={summary}
                                        meetingCode={meetingCode}
                                        title={meetingTitle}
                                        badgeLabel={summaryMode === "catchup" ? "Catch Me Up" : "Full Summary"}
                                        talkTime={liveTalkTime}
                                        agenda={agenda}
                                        whiteboardSnapshot={whiteboardSnapshot}
                                        whiteboardNotes={whiteboardNotes}
                                    />
                                ) : (
                                    <Typography variant="body2" color="text.secondary">
                                        You captured {transcript.length} transcript line(s) and {messages.length} chat message(s). Generate an AI summary before leaving?
                                    </Typography>
                                )}
                            </Stack>
                        </DialogContent>
                        <DialogActions>
                            <Button
                                variant="contained"
                                startIcon={summaryLoading ? <CircularProgress size={16} color="inherit" /> : <AutoAwesomeIcon />}
                                onClick={() => handleGenerateSummary("full")}
                                disabled={summaryLoading || totalCapturedCount === 0}
                            >
                                {summary ? "Regenerate & Save" : "Generate & Save Summary"}
                            </Button>
                            {isLoggedIn && (
                                <Button onClick={() => navigate("/history")}>
                                    View History
                                </Button>
                            )}
                            <Button onClick={() => navigate(isLoggedIn ? "/home" : "/")}>
                                Leave
                            </Button>
                        </DialogActions>
                    </Dialog>

                </div>

            }

        </div>
    )
}
