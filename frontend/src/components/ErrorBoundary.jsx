import React from "react";
import { Box, Button, Paper, Typography } from "@mui/material";

export default class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, message: "" };
    }

    static getDerivedStateFromError(error) {
        return {
            hasError: true,
            message: error?.message || "An unexpected error occurred."
        };
    }

    componentDidCatch(error) {
        console.error("NexusMeet UI error:", error);
    }

    render() {
        if (this.state.hasError) {
            return (
                <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", p: 3, bgcolor: "#f8fafc" }}>
                    <Paper variant="outlined" sx={{ p: 4, maxWidth: 480, textAlign: "center", borderRadius: 2 }}>
                        <Typography variant="h5" sx={{ fontWeight: 700, mb: 1 }}>
                            Something went wrong
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                            {this.state.message}
                        </Typography>
                        <Button variant="contained" onClick={() => { window.location.href = "/"; }}>
                            Return Home
                        </Button>
                    </Paper>
                </Box>
            );
        }

        return this.props.children;
    }
}
