'use client';

import React, { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Box,
  Card,
  Typography,
  TextField,
  Button,
  Alert,
  CircularProgress,
  IconButton,
  InputAdornment,
  Tooltip,
  useTheme,
} from '@mui/material';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import PersonIcon from '@mui/icons-material/Person';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import HubRoundedIcon from '@mui/icons-material/HubRounded';
import CompareArrowsRoundedIcon from '@mui/icons-material/CompareArrowsRounded';
import TerminalRoundedIcon from '@mui/icons-material/TerminalRounded';
import ShieldRoundedIcon from '@mui/icons-material/ShieldRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import { useColorMode } from '@/shared/theme/theme-registry';
import { EASE_OUT, MONO_FONT_FAMILY } from '@/shared/theme/theme';

function sanitizeCallbackUrl(rawUrl: string | null): string {
  if (!rawUrl || !rawUrl.startsWith('/') || rawUrl.startsWith('//')) {
    return '/clusters';
  }
  return rawUrl;
}

const CAPABILITIES = [
  {
    title: 'Topology Graph',
    desc: 'Interactive ingress, service, deployment, pod, and node mapping.',
    icon: <HubRoundedIcon aria-hidden="true" sx={{ fontSize: 18 }} />,
  },
  {
    title: 'FluxCD GitOps',
    desc: 'Manage Git, OCI, and Helm sources, Kustomizations, and image automation.',
    icon: <CompareArrowsRoundedIcon aria-hidden="true" sx={{ fontSize: 18 }} />,
  },
  {
    title: 'Pod Exec & Logs',
    desc: 'Multi-container log inspection and live in-browser terminal shells.',
    icon: <TerminalRoundedIcon aria-hidden="true" sx={{ fontSize: 18 }} />,
  },
  {
    title: 'Security & RBAC',
    desc: 'CIS benchmark audits, permission checks, and operator audit trails.',
    icon: <ShieldRoundedIcon aria-hidden="true" sx={{ fontSize: 18 }} />,
  },
];

function LoginForm() {
  const searchParams = useSearchParams();
  const callbackUrl = sanitizeCallbackUrl(searchParams.get('callbackUrl'));
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { toggleColorMode } = useColorMode();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryAfter, setRetryAfter] = useState<number | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Enter both username and password.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 429) {
          setRetryAfter(data.retryAfter || 900);
        }
        setError(data.error || 'Authentication failed. Check your credentials and try again.');
        return;
      }

      window.location.href = callbackUrl;
    } catch (err: any) {
      setError(err.message || 'Unable to reach the authentication service.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        width: '100vw',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
        backgroundImage: isDark
          ? 'radial-gradient(ellipse 80% 50% at 50% -10%, rgba(59, 130, 246, 0.12), transparent), linear-gradient(rgba(255, 255, 255, 0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.02) 1px, transparent 1px)'
          : 'radial-gradient(ellipse 80% 50% at 50% -10%, rgba(37, 99, 235, 0.08), transparent), linear-gradient(rgba(15, 23, 42, 0.028) 1px, transparent 1px), linear-gradient(90deg, rgba(15, 23, 42, 0.028) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 40px 40px, 40px 40px',
        px: { xs: 2, sm: 4 },
        py: 4,
        position: 'relative',
        overflowY: 'auto',
        transition: `background-color 200ms ${EASE_OUT}`,
      }}
    >
      {/* Top Bar Brand & Theme Toggle */}
      <Box
        sx={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          px: { xs: 2, sm: 4 },
          py: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pointerEvents: 'none',
          zIndex: 10,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, pointerEvents: 'auto' }}>
          <Box component="img" src="/icon.svg" alt="Portlight" sx={{ width: 28, height: 28, borderRadius: 1 }} />
          <Typography sx={{ fontWeight: 600, fontSize: '0.95rem', letterSpacing: '-0.02em', color: 'text.primary' }}>
            Portlight
          </Typography>
        </Box>

        <Tooltip title={isDark ? 'Switch to light mode' : 'Switch to dark mode'} arrow>
          <IconButton
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={toggleColorMode}
            sx={{
              pointerEvents: 'auto',
              p: 0.9,
              borderRadius: 2,
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.12)',
              boxShadow: isDark ? '0 2px 8px rgba(0,0,0,0.4)' : '0 2px 6px rgba(15,23,42,0.06)',
              color: 'text.secondary',
              '&:hover': {
                color: 'text.primary',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.24)' : 'rgba(15, 23, 42, 0.24)',
              },
            }}
          >
            {isDark ? <LightModeOutlinedIcon sx={{ fontSize: 18 }} /> : <DarkModeOutlinedIcon sx={{ fontSize: 18 }} />}
          </IconButton>
        </Tooltip>
      </Box>

      {/* Main Split Architectural Layout */}
      <Box
        sx={{
          width: '100%',
          maxWidth: 960,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '1.15fr 0.85fr' },
          gap: { xs: 4, md: 6 },
          alignItems: 'center',
          mt: 4,
        }}
      >
        {/* Left Studio Showcase (Desktop) */}
        <Box sx={{ display: { xs: 'none', md: 'flex' }, flexDirection: 'column', gap: 3 }}>
          <Box>
            <Box
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.85,
                px: 1.25,
                py: 0.45,
                mb: 2,
                borderRadius: 99,
                bgcolor: isDark ? 'rgba(59, 130, 246, 0.1)' : 'rgba(37, 99, 235, 0.07)',
                border: '1px solid',
                borderColor: isDark ? 'rgba(59, 130, 246, 0.24)' : 'rgba(37, 99, 235, 0.18)',
              }}
            >
              <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: 'primary.main' }} />
              <Typography sx={{ fontSize: '0.75rem', fontWeight: 500, color: 'primary.light', fontFamily: MONO_FONT_FAMILY }}>
                Kubernetes Control Plane
              </Typography>
            </Box>

            <Typography
              variant="h1"
              sx={{
                fontSize: '2.35rem',
                fontWeight: 600,
                lineHeight: 1.12,
                letterSpacing: '-0.035em',
                color: 'text.primary',
                mb: 1.5,
              }}
            >
              Cluster operations, built for speed and precision.
            </Typography>

            <Typography
              variant="body1"
              sx={{
                color: 'text.secondary',
                fontSize: '0.95rem',
                lineHeight: 1.6,
                maxWidth: 460,
              }}
            >
              Inspect live cluster state, debug multi-container workloads, manage FluxCD pipelines, and operate nodes from a unified workspace.
            </Typography>
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
            {CAPABILITIES.map((cap) => (
              <Box
                key={cap.title}
                sx={{
                  p: 1.75,
                  borderRadius: 2,
                  bgcolor: isDark ? 'rgba(17, 21, 30, 0.72)' : 'rgba(255, 255, 255, 0.8)',
                  border: '1px solid',
                  borderColor: 'divider',
                  boxShadow: isDark ? 'inset 0 1px 0 rgba(255,255,255,0.04)' : '0 1px 2px rgba(15,23,42,0.04)',
                }}
              >
                <Box
                  sx={{
                    width: 30,
                    height: 30,
                    borderRadius: 1.5,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    mb: 1.1,
                    bgcolor: isDark ? 'rgba(59, 130, 246, 0.12)' : 'rgba(37, 99, 235, 0.08)',
                    color: 'primary.main',
                  }}
                >
                  {cap.icon}
                </Box>
                <Typography sx={{ fontSize: '0.84rem', fontWeight: 600, color: 'text.primary', mb: 0.35 }}>
                  {cap.title}
                </Typography>
                <Typography sx={{ fontSize: '0.76rem', color: 'text.secondary', lineHeight: 1.45 }}>
                  {cap.desc}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>

        {/* Right Sign-in Card */}
        <Card
          elevation={0}
          sx={{
            width: '100%',
            maxWidth: 420,
            mx: 'auto',
            borderRadius: 2.5,
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(15, 23, 42, 0.1)',
            boxShadow: isDark
              ? 'inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 24px 60px -12px rgba(0, 0, 0, 0.72)'
              : '0 20px 50px -12px rgba(15, 23, 42, 0.12)',
            overflow: 'hidden',
          }}
        >
          <Box sx={{ p: { xs: 3, sm: 3.75 } }}>
            <Box sx={{ mb: 3 }}>
              <Typography
                variant="h2"
                sx={{
                  fontSize: '1.35rem',
                  fontWeight: 600,
                  letterSpacing: '-0.025em',
                  color: 'text.primary',
                }}
              >
                Sign in
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.4 }}>
                Enter your operator credentials to access your clusters.
              </Typography>
            </Box>

            {error && (
              <Alert
                id="login-error-alert"
                severity="error"
                sx={{
                  mb: 2.25,
                  bgcolor: isDark ? 'rgba(239, 68, 68, 0.12)' : '#fef2f2',
                  color: isDark ? '#fca5a5' : '#b91c1c',
                  border: '1px solid',
                  borderColor: isDark ? 'rgba(239, 68, 68, 0.28)' : '#fecaca',
                  fontSize: '0.8rem',
                  borderRadius: 1.5,
                }}
              >
                {error}
              </Alert>
            )}

            <Box component="form" onSubmit={handleSubmit} noValidate>
              <Box sx={{ mb: 2 }}>
                <Typography
                  component="label"
                  htmlFor="login-username"
                  variant="caption"
                  sx={{ color: 'text.primary', fontWeight: 500, mb: 0.7, display: 'block', fontSize: '0.78rem' }}
                >
                  Username
                </Typography>
                <TextField
                  id="login-username"
                  fullWidth
                  size="small"
                  placeholder="admin"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={loading || Boolean(retryAfter)}
                  autoComplete="username"
                  error={Boolean(error)}
                  aria-describedby={error ? 'login-error-alert' : undefined}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <PersonIcon aria-hidden="true" sx={{ color: 'text.secondary', fontSize: 18 }} />
                        </InputAdornment>
                      ),
                    },
                  }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      bgcolor: isDark ? '#0b0e14' : '#f9fafc',
                      fontSize: '0.875rem',
                    },
                  }}
                />
              </Box>

              <Box sx={{ mb: 3 }}>
                <Typography
                  component="label"
                  htmlFor="login-password"
                  variant="caption"
                  sx={{ color: 'text.primary', fontWeight: 500, mb: 0.7, display: 'block', fontSize: '0.78rem' }}
                >
                  Password
                </Typography>
                <TextField
                  id="login-password"
                  fullWidth
                  size="small"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading || Boolean(retryAfter)}
                  autoComplete="current-password"
                  error={Boolean(error)}
                  aria-describedby={error ? 'login-error-alert' : undefined}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <LockOutlinedIcon aria-hidden="true" sx={{ color: 'text.secondary', fontSize: 18 }} />
                        </InputAdornment>
                      ),
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            aria-label="Toggle password visibility"
                            onClick={() => setShowPassword(!showPassword)}
                            edge="end"
                            size="small"
                            sx={{ color: 'text.secondary' }}
                          >
                            {showPassword ? <VisibilityOff sx={{ fontSize: 18 }} /> : <Visibility sx={{ fontSize: 18 }} />}
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                  }}
                  sx={{
                    '& .MuiOutlinedInput-root': {
                      bgcolor: isDark ? '#0b0e14' : '#f9fafc',
                      fontSize: '0.875rem',
                    },
                  }}
                />
              </Box>

              <Button
                type="submit"
                fullWidth
                variant="contained"
                color="primary"
                disabled={loading || Boolean(retryAfter)}
                endIcon={!loading ? <ArrowForwardRoundedIcon aria-hidden="true" sx={{ fontSize: '1rem !important' }} /> : undefined}
                sx={{
                  py: 1.15,
                  fontWeight: 600,
                  fontSize: '0.875rem',
                }}
              >
                {loading ? <CircularProgress size={20} color="inherit" /> : 'Sign in to console'}
              </Button>
            </Box>
          </Box>
        </Card>
      </Box>
    </Box>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <Box
          sx={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: 'background.default',
          }}
        >
          <CircularProgress size={32} color="primary" />
        </Box>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
