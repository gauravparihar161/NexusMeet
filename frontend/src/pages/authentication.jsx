import * as React from 'react';
import {
    Alert,
    Avatar,
    Box,
    Button,
    CircularProgress,
    CssBaseline,
    Grid,
    Paper,
    Snackbar,
    Stack,
    TextField,
    Typography
} from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { AuthContext } from '../contexts/AuthContext';

const defaultTheme = createTheme();

export default function Authentication() {
    const [username, setUsername] = React.useState("");
    const [password, setPassword] = React.useState("");
    const [name, setName] = React.useState("");
    const [error, setError] = React.useState("");
    const [message, setMessage] = React.useState("");
    const [formState, setFormState] = React.useState(0); // 0 = Sign In, 1 = Sign Up
    const [open, setOpen] = React.useState(false);
    const [loading, setLoading] = React.useState(false);

    const { handleRegister, handleLogin } = React.useContext(AuthContext);

    const switchMode = (nextMode) => {
        setFormState(nextMode);
        setError("");
    };

    const handleAuth = async (e) => {
        if (e) e.preventDefault();
        setError("");

        if (formState === 1 && !name.trim()) {
            setError("Please enter your full name.");
            return;
        }
        if (!username.trim() || !password) {
            setError("Please enter both username and password.");
            return;
        }

        setLoading(true);
        try {
            if (formState === 0) {
                await handleLogin(username.trim(), password);
            } else {
                const result = await handleRegister(name.trim(), username.trim(), password);
                setMessage(result || "Account created! Please sign in.");
                setOpen(true);
                setName("");
                setPassword("");
                setFormState(0);
            }
        } catch (err) {
            setError(err?.response?.data?.message || "Something went wrong. Please check your connection and try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <ThemeProvider theme={defaultTheme}>
            <Grid container component="main" sx={{ minHeight: '100vh' }}>
                <CssBaseline />
                <Grid
                    item
                    xs={false}
                    sm={5}
                    md={7}
                    sx={{
                        display: { xs: 'none', sm: 'flex' },
                        flexDirection: 'column',
                        justifyContent: 'center',
                        px: { sm: 5, md: 9 },
                        color: '#ffffff',
                        background: 'linear-gradient(135deg, #0f172a 0%, #312e81 55%, #4f46e5 100%)'
                    }}
                >
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }}>
                        <AutoAwesomeIcon sx={{ color: '#fde047' }} />
                        <Typography variant="h5" sx={{ fontWeight: 800 }}>
                            NexusMeet
                        </Typography>
                    </Stack>
                    <Typography variant="h3" sx={{ fontWeight: 800, mb: 2, lineHeight: 1.15 }}>
                        Meetings that remember everything.
                    </Typography>
                    <Typography variant="body1" sx={{ color: 'rgba(255,255,255,0.82)', maxWidth: 480, lineHeight: 1.6 }}>
                        HD video calls paired with live translated captions, smart agenda tracking, collaborative whiteboard AI notes, an action item board, and cross-meeting memory.
                    </Typography>
                </Grid>

                <Grid item xs={12} sm={7} md={5} component={Paper} elevation={6} square sx={{ display: 'flex', alignItems: 'center' }}>
                    <Box
                        sx={{
                            width: '100%',
                            maxWidth: 420,
                            mx: 'auto',
                            my: 6,
                            px: 4,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                        }}
                    >
                        <Avatar sx={{ m: 1, bgcolor: '#4f46e5' }}>
                            <LockOutlinedIcon />
                        </Avatar>
                        <Typography variant="h5" sx={{ fontWeight: 700, mb: 2 }}>
                            {formState === 0 ? "Welcome back" : "Create your account"}
                        </Typography>

                        <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
                            <Button
                                variant={formState === 0 ? "contained" : "outlined"}
                                onClick={() => switchMode(0)}
                            >
                                Sign In
                            </Button>
                            <Button
                                variant={formState === 1 ? "contained" : "outlined"}
                                onClick={() => switchMode(1)}
                            >
                                Sign Up
                            </Button>
                        </Stack>

                        <Box component="form" onSubmit={handleAuth} noValidate sx={{ mt: 1, width: '100%' }}>
                            {formState === 1 && (
                                <TextField
                                    margin="normal"
                                    required
                                    fullWidth
                                    id="full-name"
                                    label="Full Name"
                                    name="name"
                                    value={name}
                                    autoComplete="name"
                                    autoFocus
                                    onChange={(e) => setName(e.target.value)}
                                />
                            )}

                            <TextField
                                margin="normal"
                                required
                                fullWidth
                                id="username"
                                label="Username"
                                name="username"
                                value={username}
                                autoComplete="username"
                                autoFocus={formState === 0}
                                onChange={(e) => setUsername(e.target.value)}
                            />
                            <TextField
                                margin="normal"
                                required
                                fullWidth
                                name="password"
                                label="Password"
                                value={password}
                                type="password"
                                autoComplete={formState === 0 ? "current-password" : "new-password"}
                                onChange={(e) => setPassword(e.target.value)}
                                id="password"
                            />

                            {error && (
                                <Alert severity="error" sx={{ mt: 1.5 }}>
                                    {error}
                                </Alert>
                            )}

                            <Button
                                type="submit"
                                fullWidth
                                variant="contained"
                                disabled={loading}
                                startIcon={loading ? <CircularProgress size={16} color="inherit" /> : null}
                                sx={{ mt: 3, mb: 2, py: 1.2 }}
                            >
                                {formState === 0 ? "Sign In" : "Create Account"}
                            </Button>
                        </Box>
                    </Box>
                </Grid>
            </Grid>

            <Snackbar
                open={open}
                autoHideDuration={4000}
                onClose={() => setOpen(false)}
                message={message}
            />
        </ThemeProvider>
    );
}
