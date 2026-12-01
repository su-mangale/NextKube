'use client';

import React from 'react';
import { Box, Typography, useTheme } from '@mui/material';
import { MONO_FONT_FAMILY } from '../theme/theme';

export type BadgeTone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

export interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  dot?: boolean;
  mono?: boolean;
  onClick?: (e: React.MouseEvent<HTMLElement>) => void;
}

export function inferStatusTone(status?: string): BadgeTone {
  const s = (status || '').toLowerCase();
  if (
    s === 'running' ||
    s === 'ready' ||
    s === 'healthy' ||
    s === 'bound' ||
    s === 'deployed' ||
    s === 'success' ||
    s === 'programmed' ||
    s === 'synced' ||
    s === 'active' ||
    s === 'completed' ||
    s === 'succeeded'
  ) {
    return 'success';
  }
  if (
    s === 'pending' ||
    s === 'warning' ||
    s === 'degraded' ||
    s === 'reconciling' ||
    s === 'provisioning' ||
    s === 'schedulingdisabled' ||
    s === 'terminating'
  ) {
    return 'warning';
  }
  if (
    s === 'failed' ||
    s === 'error' ||
    s === 'crashloopbackoff' ||
    s === 'imagepullbackoff' ||
    s === 'errimagepull' ||
    s === 'notready' ||
    s === 'critical' ||
    s === 'stalled' ||
    s.includes('error') ||
    s.includes('fail')
  ) {
    return 'error';
  }
  if (s === 'info' || s === 'normal' || s === 'available') {
    return 'info';
  }
  return 'neutral';
}

export function StatusBadge({
  label,
  tone,
  dot = true,
  mono = false,
  onClick,
}: StatusBadgeProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const resolvedTone = tone || inferStatusTone(label);

  const toneStyles: Record<BadgeTone, { bg: string; border: string; text: string; dotColor: string }> = {
    success: {
      bg: isDark ? 'rgba(16, 185, 129, 0.12)' : 'rgba(5, 150, 105, 0.08)',
      border: isDark ? 'rgba(16, 185, 129, 0.26)' : 'rgba(5, 150, 105, 0.22)',
      text: isDark ? '#34d399' : '#047857',
      dotColor: '#10b981',
    },
    warning: {
      bg: isDark ? 'rgba(245, 158, 11, 0.12)' : 'rgba(217, 119, 6, 0.09)',
      border: isDark ? 'rgba(245, 158, 11, 0.28)' : 'rgba(217, 119, 6, 0.24)',
      text: isDark ? '#fbbf24' : '#b45309',
      dotColor: '#f59e0b',
    },
    error: {
      bg: isDark ? 'rgba(239, 68, 68, 0.14)' : 'rgba(220, 38, 38, 0.08)',
      border: isDark ? 'rgba(239, 68, 68, 0.3)' : 'rgba(220, 38, 38, 0.22)',
      text: isDark ? '#f87171' : '#b91c1c',
      dotColor: '#ef4444',
    },
    info: {
      bg: isDark ? 'rgba(59, 130, 246, 0.14)' : 'rgba(37, 99, 235, 0.08)',
      border: isDark ? 'rgba(59, 130, 246, 0.28)' : 'rgba(37, 99, 235, 0.22)',
      text: isDark ? '#60a5fa' : '#1d4ed8',
      dotColor: '#3b82f6',
    },
    neutral: {
      bg: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.05)',
      border: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(15, 23, 42, 0.1)',
      text: isDark ? '#cbd5e1' : '#374151',
      dotColor: isDark ? '#94a3b8' : '#64748b',
    },
  };

  const st = toneStyles[resolvedTone];

  return (
    <Box
      component={onClick ? 'button' : 'span'}
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.65,
        px: 0.9,
        py: 0.25,
        borderRadius: '6px',
        bgcolor: st.bg,
        border: `1px solid ${st.border}`,
        color: st.text,
        cursor: onClick ? 'pointer' : 'default',
        fontFamily: mono ? MONO_FONT_FAMILY : 'inherit',
        lineHeight: 1.25,
        whiteSpace: 'nowrap',
        verticalAlign: 'middle',
        ...(onClick
          ? {
              '&:hover': {
                filter: isDark ? 'brightness(1.12)' : 'brightness(0.96)',
              },
            }
          : {}),
      }}
    >
      {dot && (
        <Box
          component="span"
          aria-hidden="true"
          sx={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            bgcolor: st.dotColor,
            flexShrink: 0,
          }}
        />
      )}
      <Typography
        component="span"
        sx={{
          fontSize: '0.72rem',
          fontWeight: 600,
          fontFamily: 'inherit',
          color: 'inherit',
          lineHeight: 1.2,
        }}
      >
        {label}
      </Typography>
    </Box>
  );
}
