'use client';

import React from 'react';
import {
  Box,
  Button,
  IconButton,
  Tooltip,
  alpha,
  useTheme,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import TerminalRoundedIcon from '@mui/icons-material/TerminalRounded';
import ViewInArRoundedIcon from '@mui/icons-material/ViewInArRounded';
import { EASE_OUT, MONO_FONT_FAMILY } from '../theme/theme';
import type { ExecSessionItem } from './ActionDock';

export interface FloatingConsoleButtonProps {
  isConsoleOpen: boolean;
  isConsoleConnected?: boolean;
  isConsoleMinimized?: boolean;
  onToggleConsole: () => void;
  execSessions?: ExecSessionItem[];
  onToggleSession?: (sessionId: string) => void;
  onCloseSession?: (sessionId: string) => void;
}

export function FloatingConsoleButton({
  isConsoleOpen,
  isConsoleConnected = false,
  isConsoleMinimized = false,
  onToggleConsole,
  execSessions = [],
  onToggleSession,
  onCloseSession,
}: FloatingConsoleButtonProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const consoleVisible = isConsoleOpen && !isConsoleMinimized;

  if (consoleVisible && execSessions.length === 0) {
    return null;
  }

  return (
    <Box
      aria-label="Floating console launcher"
      sx={{
        position: 'fixed',
        bottom: 20,
        right: 20,
        zIndex: 1200,
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        pointerEvents: 'none',
      }}
    >
      {execSessions.map((sess) => (
        <Box
          key={sess.id}
          sx={{
            pointerEvents: 'auto',
            display: 'inline-flex',
            alignItems: 'center',
            height: 36,
            pl: 1.25,
            pr: 0.6,
            borderRadius: 99,
            bgcolor: isDark ? '#0f172a' : '#1e293b',
            color: '#f8fafc',
            border: '1px solid',
            borderColor: alpha('#38bdf8', 0.35),
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
            gap: 0.5,
          }}
        >
          <Button
            size="small"
            onClick={() => onToggleSession?.(sess.id)}
            aria-label={`Focus exec shell for ${sess.resourceName}`}
            startIcon={<ViewInArRoundedIcon sx={{ fontSize: 15, color: '#38bdf8' }} aria-hidden="true" />}
            sx={{
              minWidth: 'auto',
              height: 28,
              px: 0.5,
              py: 0,
              textTransform: 'none',
              color: '#f8fafc',
              fontFamily: MONO_FONT_FAMILY,
              fontSize: '0.74rem',
              fontWeight: 600,
              '& .MuiButton-startIcon': { mr: 0.6, ml: 0 },
            }}
          >
            <Box component="span" sx={{ maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {sess.resourceName}
            </Box>
          </Button>
          {onCloseSession && (
            <IconButton
              aria-label={`Close exec session ${sess.resourceName}`}
              size="small"
              onClick={() => onCloseSession(sess.id)}
              sx={{ p: 0.35, color: '#94a3b8', '&:hover': { color: '#f87171' } }}
            >
              <CloseRoundedIcon sx={{ fontSize: 14 }} />
            </IconButton>
          )}
        </Box>
      ))}

      {!consoleVisible && (
        <Tooltip title={isConsoleMinimized ? 'Restore KubeConsole (Ctrl+\\)' : 'Launch KubeConsole (Ctrl+\\)'} placement="left">
          <Box sx={{ position: 'relative', pointerEvents: 'auto' }}>
            <IconButton
              aria-label={isConsoleMinimized ? 'Restore KubeConsole' : 'Launch KubeConsole'}
              onClick={onToggleConsole}
              sx={{
                width: 46,
                height: 46,
                borderRadius: '50%',
                bgcolor: isDark ? '#111827' : '#0f172a',
                color: '#38bdf8',
                border: '1px solid',
                borderColor: alpha('#38bdf8', 0.38),
                boxShadow: isDark
                  ? '0 10px 28px rgba(0, 0, 0, 0.55)'
                  : '0 10px 26px rgba(15, 23, 42, 0.25)',
                transition: `transform 160ms ${EASE_OUT}, border-color 160ms ${EASE_OUT}, background-color 160ms ${EASE_OUT}`,
                '&:hover': {
                  bgcolor: isDark ? '#1e293b' : '#1e293b',
                  borderColor: '#38bdf8',
                  transform: 'scale(1.06)',
                },
              }}
            >
              <TerminalRoundedIcon sx={{ fontSize: 22 }} aria-hidden="true" />
            </IconButton>

            {isConsoleConnected && (
              <Box
                sx={{
                  position: 'absolute',
                  top: 2,
                  right: 2,
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  bgcolor: isConsoleMinimized ? '#f59e0b' : '#10b981',
                  border: `2px solid ${isDark ? '#090d16' : '#ffffff'}`,
                  pointerEvents: 'none',
                }}
              />
            )}
          </Box>
        </Tooltip>
      )}
    </Box>
  );
}
