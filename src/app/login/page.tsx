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
import { useColorMode } from '@/shared/theme/theme-registry';
import { EASE_OUT } from '@/shared/theme/theme';

function sanitizeCallbackUrl(rawUrl: string | null): string {
  if (!rawUrl || !rawUrl.startsWith('/') || rawUrl.startsWith('//')) {
    return '/clusters';
  }
  return rawUrl;
}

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
          ? 'linear-gradient(rgba(255, 255, 255, 0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.025) 1px, transparent 1px)'
          : 'linear-gradient(rgba(15, 23, 42, 0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(15, 23, 42, 0.03) 1px, transparent 1px)',
        backgroundSize: '32px 32px',
        px: 2,
        position: 'relative',
        overflow: 'hidden',
        transition: `background-color 200ms ${EASE_OUT}`,
      }}
    >
      {/* Top right Theme Mode Switcher */}
      <Box sx={{ position: 'absolute', top: 20, right: 20, zIndex: 10 }}>
        <Tooltip title={isDark ? 'Switch to light mode' : 'Switch to dark mode'} arrow>
          <IconButton
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={toggleColorMode}
            sx={{
              p: 1,
              borderRadius: 1.75,
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
              color: 'text.secondary',
              transition: `border-color 150ms ${EASE_OUT}, color 150ms ${EASE_OUT}`,
              '@media (hover: hover) and (pointer: fine)': {
                '&:hover': {
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.2)' : 'rgba(15, 23, 42, 0.22)',
                  color: 'text.primary',
                },
              },
            }}
          >
            {isDark ? <LightModeOutlinedIcon sx={{ fontSize: 19 }} /> : <DarkModeOutlinedIcon sx={{ fontSize: 19 }} />}
          </IconButton>
        </Tooltip>
      </Box>

      <Card
        elevation={0}
        sx={{
          maxWidth: 416,
          width: '100%',
          borderRadius: 2.5,
          bgcolor: 'background.paper',
          border: '1px solid',
          borderColor: isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(15, 23, 42, 0.11)',
          boxShadow: isDark
            ? '0 24px 48px -12px rgba(0, 0, 0, 0.65)'
            : '0 20px 40px -12px rgba(15, 23, 42, 0.1)',
          overflow: 'hidden',
        }}
      >
        <Box sx={{ p: { xs: 3, sm: 4 } }}>
          {/* Brand Header */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 3 }}>
            <Box
              component="img"
              src="/icon.svg"
              alt="NextKube"
              sx={{
                width: 38,
                height: 38,
                borderRadius: 1.5,
                flexShrink: 0,
              }}
            />
            <Box>
              <Typography
                variant="h5"
                sx={{
                  fontWeight: 600,
                  letterSpacing: '-0.02em',
                  color: 'text.primary',
                  lineHeight: 1.2,
                }}
              >
                NextKube
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  color: 'text.secondary',
                  fontSize: '0.8rem',
                  mt: 0.25,
                }}
              >
                Sign in to your cluster operations console
              </Typography>
            </Box>
          </Box>

          {/* Error Feedback */}
          {error && (
            <Alert
              severity="error"
              sx={{
                mb: 2.5,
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

          {/* Login Form */}
          <Box component="form" onSubmit={handleSubmit} noValidate>
            <Box sx={{ mb: 2 }}>
              <Typography
                component="label"
                htmlFor="login-username"
                variant="caption"
                sx={{ color: 'text.secondary', fontWeight: 500, mb: 0.75, display: 'block', fontSize: '0.78rem' }}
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
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <PersonIcon sx={{ color: 'text.secondary', fontSize: 18 }} />
                      </InputAdornment>
                    ),
                  },
                }}
                sx={{
                  '& .MuiOutlinedInput-root': {
                    bgcolor: isDark ? '#0a0c10' : '#f9fafb',
                    borderRadius: 1.5,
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
                sx={{ color: 'text.secondary', fontWeight: 500, mb: 0.75, display: 'block', fontSize: '0.78rem' }}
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
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <LockOutlinedIcon sx={{ color: 'text.secondary', fontSize: 18 }} />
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
                    bgcolor: isDark ? '#0a0c10' : '#f9fafb',
                    borderRadius: 1.5,
                    fontSize: '0.875rem',
                  },
                }}
              />
            </Box>

            <Button
              type="submit"
              fullWidth
              variant="contained"
              disabled={loading || Boolean(retryAfter)}
              sx={{
                py: 1.1,
                fontWeight: 600,
                fontSize: '0.875rem',
                borderRadius: 1.5,
              }}
            >
              {loading ? <CircularProgress size={20} color="inherit" /> : 'Sign in'}
            </Button>
          </Box>
        </Box>
      </Card>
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
