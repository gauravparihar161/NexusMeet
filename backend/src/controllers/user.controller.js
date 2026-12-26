import httpStatus from "http-status";
import { User } from "../models/user.model.js";
import bcrypt from "bcrypt";
import crypto from "crypto";
import { Meeting } from "../models/meeting.model.js";

const login = async (req, res) => {
    const username = String(req.body?.username || "").trim();
    const password = String(req.body?.password || "");

    if (!username || !password) {
        return res.status(httpStatus.BAD_REQUEST).json({ message: "Please enter both username and password." });
    }

    try {
        const user = await User.findOne({ username });
        if (!user) {
            return res.status(httpStatus.NOT_FOUND).json({ message: "User not found." });
        }

        const isPasswordCorrect = await bcrypt.compare(password, user.password);

        if (isPasswordCorrect) {
            const token = crypto.randomBytes(32).toString("hex");
            user.token = token;
            await user.save();
            return res.status(httpStatus.OK).json({
                token,
                user: { name: user.name, username: user.username }
            });
        }

        return res.status(httpStatus.UNAUTHORIZED).json({ message: "Invalid username or password." });
    } catch {
        return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({ message: "Unable to sign in right now. Please try again." });
    }
};

const register = async (req, res) => {
    const name = String(req.body?.name || "").trim();
    const username = String(req.body?.username || "").trim();
    const password = String(req.body?.password || "");

    if (!name || !username || !password) {
        return res.status(httpStatus.BAD_REQUEST).json({ message: "Name, username, and password are required." });
    }
    if (username.length < 3) {
        return res.status(httpStatus.BAD_REQUEST).json({ message: "Username must be at least 3 characters." });
    }
    if (password.length < 6) {
        return res.status(httpStatus.BAD_REQUEST).json({ message: "Password must be at least 6 characters." });
    }

    try {
        const existingUser = await User.findOne({ username });
        if (existingUser) {
            return res.status(httpStatus.CONFLICT).json({ message: "Username is already taken." });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const newUser = new User({
            name,
            username,
            password: hashedPassword
        });

        await newUser.save();

        return res.status(httpStatus.CREATED).json({ message: "Account created! You can sign in now." });
    } catch {
        return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({ message: "Unable to register right now. Please try again." });
    }
};

const logout = async (req, res) => {
    const token = String(req.body?.token || "").trim();
    if (!token) {
        return res.status(httpStatus.OK).json({ message: "Logged out." });
    }
    try {
        await User.updateOne({ token }, { $unset: { token: "" } });
        return res.status(httpStatus.OK).json({ message: "Logged out." });
    } catch {
        return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({ message: "Unable to log out right now." });
    }
};

const getUserHistory = async (req, res) => {
    const token = String(req.query?.token || "").trim();
    if (!token) {
        return res.status(httpStatus.UNAUTHORIZED).json({ message: "Authentication token required." });
    }

    try {
        const user = await User.findOne({ token });
        if (!user) {
            return res.status(httpStatus.UNAUTHORIZED).json({ message: "Session expired. Please sign in again." });
        }
        const meetings = await Meeting.find({ user_id: user.username }).sort({ date: -1 }).limit(100);
        return res.status(httpStatus.OK).json(meetings);
    } catch {
        return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({ message: "Could not load meeting history." });
    }
};

const addToHistory = async (req, res) => {
    const token = String(req.body?.token || "").trim();
    const meetingCode = String(req.body?.meeting_code || "").trim();

    if (!token) {
        return res.status(httpStatus.UNAUTHORIZED).json({ message: "Authentication token required." });
    }
    if (!meetingCode) {
        return res.status(httpStatus.BAD_REQUEST).json({ message: "Meeting code is required." });
    }

    try {
        const user = await User.findOne({ token });
        if (!user) {
            return res.status(httpStatus.UNAUTHORIZED).json({ message: "Session expired. Please sign in again." });
        }

        const newMeeting = new Meeting({
            user_id: user.username,
            meetingCode: meetingCode.slice(0, 80)
        });

        await newMeeting.save();

        return res.status(httpStatus.CREATED).json({ message: "Added code to history", meetingId: newMeeting._id });
    } catch {
        return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({ message: "Could not save meeting to history." });
    }
};

export { login, register, logout, getUserHistory, addToHistory };
