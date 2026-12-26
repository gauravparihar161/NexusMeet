import React from 'react'
import "../App.css"
import { Link, useNavigate } from 'react-router-dom'

const generateRoomCode = () =>
    Math.random().toString(36).slice(2, 10);

export default function LandingPage() {
    const router = useNavigate();

    return (
        <div className='landingPageContainer'>
            <nav>
                <div className='navHeader'>
                    <h2>NexusMeet</h2>
                </div>
                <div className='navlist'>
                    <p onClick={() => router(`/${generateRoomCode()}`)}>Join as Guest</p>
                    <p onClick={() => router("/auth")}>Register</p>
                    <div onClick={() => router("/auth")} role='button'>
                        <p>Login</p>
                    </div>
                </div>
            </nav>

            <div className="landingMainContainer">
                <div>
                    <h1><span style={{ color: "#FF9839" }}>Smarter</span> Video Meetings with Built-In AI</h1>

                    <p style={{ fontSize: "1.15rem", opacity: 0.9, marginTop: "0.75rem", maxWidth: "560px" }}>
                        Live translated captions, smart agenda tracking, collaborative whiteboard notes, action boards, and cross-meeting memory.
                    </p>
                    <div role='button'>
                        <Link to={"/auth"}>Get Started</Link>
                    </div>
                </div>
                <div>
                    <img src="/mobile.png" alt="NexusMeet preview" />
                </div>
            </div>
        </div>
    )
}
