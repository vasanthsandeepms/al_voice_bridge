import { useRef, useState, useEffect } from 'react';
import './Login.css';
import logo from '../assets/image.png';

const API_URL = import.meta.env.VITE_API_BASE_URL || window.location.origin;

function Login({ onLogin }) {
    const [isRegistering, setIsRegistering] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    // Uncontrolled inputs: the credentials live only in the DOM nodes until
    // submit and are never mirrored into React state / logged / persisted.
    const emailRef = useRef(null);
    const passwordRef = useRef(null);
    const csrfRef = useRef('');

    // Fetch a CSRF token (double-submit cookie) before any auth POST.
    useEffect(() => {
        fetch(`${API_URL}/api/auth/csrf`, { credentials: 'include' })
            .then((r) => r.json())
            .then((d) => { csrfRef.current = d.csrfToken || ''; })
            .catch(() => { /* handled on submit */ });
    }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        const email = emailRef.current?.value?.trim() || '';
        const password = passwordRef.current?.value || '';

        if (!email || !password) {
            setError('Please enter both email and password');
            setLoading(false);
            return;
        }

        const endpoint = isRegistering ? 'register' : 'login';

        try {
            const res = await fetch(`${API_URL}/api/auth/${endpoint}`, {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-Token': csrfRef.current,
                },
                body: JSON.stringify({ email, password }),
            });

            const data = await res.json();

            if (!res.ok || !data.status) {
                setError(data.error || 'Authentication failed');
            } else {
                localStorage.setItem('isAuthenticated', 'true');
                localStorage.setItem('token', data.token);
                localStorage.setItem('csrfToken', data.csrfToken || '');
                localStorage.setItem('email', data.email);
                if (passwordRef.current) passwordRef.current.value = '';
                onLogin();
            }
        } catch (err) {
            setError('Server connection failed. Is the backend running?');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="pg">

            {/* ── Left brand panel ── */}
            <div className="pg-left">
                <img src={logo} alt="Ashok Leyland" className="brand-logo-img" />

                <div className="brand-product">AL-<em>VoiceBridge</em></div>
                <div className="brand-desc">Ashok Leyland Powered – Multilingual Video Platform</div>

                <div className="brand-divider" />

                <div className="brand-pills">
                    {[
                        'AI-Powered Voice Dubbing',
                        'Multi-Language Support',
                        'Frame-Accurate Timeline Editor',
                        'One-Click FFmpeg Export',
                    ].map((text) => (
                        <div className="brand-pill" key={text}>
                            <div className="pill-dot" />
                            <span className="pill-text">{text}</span>
                        </div>
                    ))}
                </div>
            </div>

            {/* ── Right form panel ── */}
            <div className="pg-right">
                <div className="form-eyebrow">Video Translation System</div>
                <div className="form-heading">Welcome back</div>
                <div className="form-sub">Sign in to your AL-VoiceBridge account</div>

                <div className="toggle-row">
                    <button
                        type="button"
                        className={`toggle-btn${!isRegistering ? ' on' : ''}`}
                        onClick={() => { setIsRegistering(false); setError(''); }}
                    >
                        Sign In
                    </button>
                    <button
                        type="button"
                        className={`toggle-btn${isRegistering ? ' on' : ''}`}
                        onClick={() => { setIsRegistering(true); setError(''); }}
                    >
                        Register
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="f-group">
                        <label className="f-label" htmlFor="email">Email Address</label>
                        <input
                            className="f-input"
                            type="email"
                            id="email"
                            name="email"
                            ref={emailRef}
                            defaultValue=""
                            placeholder="you@ashokleyland.com"
                            required
                            autoFocus
                        />
                    </div>

                    <div className="f-group">
                        <label className="f-label" htmlFor="password">Password</label>
                        <input
                            className="f-input"
                            type="password"
                            id="password"
                            name="password"
                            ref={passwordRef}
                            defaultValue=""
                            autoComplete={isRegistering ? 'new-password' : 'current-password'}
                            placeholder="••••••••"
                            required
                        />
                    </div>

                    {error && (
                        <div className="login-error">{error}</div>
                    )}

                    <button
                        type="submit"
                        className="submit-btn"
                        disabled={loading}
                    >
                        {loading ? 'Processing…' : isRegistering ? 'Create Account' : 'Sign In to Portal'}
                    </button>
                </form>

                <div className="footer-note">
                    Need access? <a>Contact your administrator</a>
                </div>
            </div>

        </div>
    );
}

export default Login;
