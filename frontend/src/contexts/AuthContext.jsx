import axios from "axios";
import httpStatus from "http-status";
import { createContext, useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import server from "../environment";


export const AuthContext = createContext({});

const client = axios.create({
    baseURL: `${server}/api/v1/users`
})

const meetingsClient = axios.create({
    baseURL: `${server}/api/v1/meetings`
})


export const AuthProvider = ({ children }) => {

    const authContext = useContext(AuthContext);


    const [userData, setUserData] = useState(authContext);


    const router = useNavigate();

    const handleRegister = async (name, username, password) => {
        try {
            let request = await client.post("/register", {
                name: name,
                username: username,
                password: password
            })


            if (request.status === httpStatus.CREATED) {
                return request.data.message;
            }
        } catch (err) {
            throw err;
        }
    }

    const handleLogin = async (username, password) => {
        try {
            let request = await client.post("/login", {
                username: username,
                password: password
            });

            if (request.status === httpStatus.OK) {
                localStorage.setItem("token", request.data.token);
                router("/home")
            }
        } catch (err) {
            throw err;
        }
    }

    const handleLogout = async () => {
        const token = localStorage.getItem("token");
        localStorage.removeItem("token");
        try {
            if (token) {
                await client.post("/logout", { token });
            }
        } catch {
            // Clear local session even if server logout fails
        }
        router("/auth");
    }

    const getHistoryOfUser = async () => {
        try {
            let request = await client.get("/get_all_activity", {
                params: {
                    token: localStorage.getItem("token")
                }
            });
            return request.data
        } catch (err) {
            throw err;
        }
    }

    const addToUserHistory = async (meetingCode) => {
        try {
            let request = await client.post("/add_to_activity", {
                token: localStorage.getItem("token"),
                meeting_code: meetingCode
            });
            return request
        } catch (e) {
            throw e;
        }
    }

    const summarizeMeeting = async ({
        meetingCode,
        transcript,
        messages,
        mode = "full",
        meetingMode = "general",
        agenda = [],
        whiteboardSnapshot = "",
        whiteboardNotes = "",
        save = true,
        title = ""
    }) => {
        let request = await meetingsClient.post("/summarize", {
            meetingCode,
            transcript,
            messages,
            mode,
            meetingMode,
            agenda,
            whiteboardSnapshot,
            whiteboardNotes,
            token: localStorage.getItem("token"),
            save,
            title
        });
        return request.data;
    }

    const askMeeting = async ({ transcript, messages, question }) => {
        let request = await meetingsClient.post("/ask", {
            transcript,
            messages,
            question
        });
        return request.data;
    }

    const translateCaption = async ({ text, targetLanguage }) => {
        let request = await meetingsClient.post("/translate", {
            text,
            targetLanguage
        });
        return request.data;
    }

    const checkAgendaProgress = async ({ agenda, transcript, messages }) => {
        let request = await meetingsClient.post("/agenda-check", {
            agenda,
            transcript,
            messages
        });
        return request.data;
    }

    const analyzeWhiteboard = async ({ imageDataUrl, context = "", meetingCode = "", save = false }) => {
        let request = await meetingsClient.post("/whiteboard-notes", {
            imageDataUrl,
            context,
            meetingCode,
            token: localStorage.getItem("token"),
            save
        });
        return request.data;
    }

    const askMeetingBrain = async ({ question }) => {
        let request = await meetingsClient.post("/brain", {
            token: localStorage.getItem("token"),
            question
        });
        return request.data;
    }

    const getAllActionItems = async () => {
        let request = await meetingsClient.get("/action-items/all", {
            params: {
                token: localStorage.getItem("token")
            }
        });
        return request.data;
    }

    const toggleActionItem = async ({ meetingId, itemIndex, completed }) => {
        let request = await meetingsClient.patch(`/${meetingId}/action-items/${itemIndex}`, {
            token: localStorage.getItem("token"),
            completed
        });
        return request.data;
    }


    const data = {
        userData,
        setUserData,
        addToUserHistory,
        getHistoryOfUser,
        handleRegister,
        handleLogin,
        handleLogout,
        summarizeMeeting,
        askMeeting,
        translateCaption,
        checkAgendaProgress,
        analyzeWhiteboard,
        askMeetingBrain,
        getAllActionItems,
        toggleActionItem
    }

    return (
        <AuthContext.Provider value={data}>
            {children}
        </AuthContext.Provider>
    )

}
