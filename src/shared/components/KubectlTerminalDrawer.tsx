'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Paper,
  Box,
  Typography,
  IconButton,
  Tooltip,
  Chip,
  Button,
  useTheme,
} from '@mui/material';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import DeleteSweepIcon from '@mui/icons-material/DeleteSweep';
import RemoveIcon from '@mui/icons-material/Remove';
import CloudQueueIcon from '@mui/icons-material/CloudQueue';
import ViewAgendaOutlinedIcon from '@mui/icons-material/ViewAgendaOutlined';
import LayersOutlinedIcon from '@mui/icons-material/LayersOutlined';
import EventNoteOutlinedIcon from '@mui/icons-material/EventNoteOutlined';
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import SpeedOutlinedIcon from '@mui/icons-material/SpeedOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import VerticalAlignBottomIcon from '@mui/icons-material/VerticalAlignBottom';
import CodeIcon from '@mui/icons-material/Code';
import CloseIcon from '@mui/icons-material/Close';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CheckIcon from '@mui/icons-material/Check';
import { copyTextToClipboard } from '../utils/clipboard';
import { MONO_FONT_FAMILY } from '../theme/theme';

import '@xterm/xterm/css/xterm.css';
import type { Terminal } from '@xterm/xterm';
import type { FitAddon } from '@xterm/addon-fit';

export interface KubectlTerminalDrawerProps {
  open: boolean;
  minimized?: boolean;
  defaultDockMode?: 'docked' | 'floating';
  onMinimize?: () => void;
  onRestore?: () => void;
  onClose: () => void;
  onOpen?: () => void;
  clusterId: string;
  zIndex?: number;
  onFocus?: () => void;
}

// Light theme inspired by VS Code Light+ / GitHub Light
const lightTerminalTheme = {
  background: '#ffffff',
  foreground: '#0f172a', // slate-900
  cursor: '#0284c7', // sky-600
  cursorAccent: '#ffffff',
  selectionBackground: '#bae6fd',
  selectionForeground: '#0f172a',
  black: '#1e293b',
  red: '#dc2626',
  green: '#16a34a',
  yellow: '#ca8a04',
  blue: '#2563eb',
  magenta: '#9333ea',
  cyan: '#0284c7',
  white: '#64748b',
  brightBlack: '#475569',
  brightRed: '#ef4444',
  brightGreen: '#22c55e',
  brightYellow: '#eab308',
  brightBlue: '#3b82f6',
  brightMagenta: '#a855f7',
  brightCyan: '#06b6d4',
  brightWhite: '#0f172a',
};

// Dark theme inspired by GitHub Dark Default / OneDark
const darkTerminalTheme = {
  background: '#090d16', // deep dark slate
  foreground: '#e2e8f0', // slate-200
  cursor: '#38bdf8', // sky-400
  cursorAccent: '#090d16',
  selectionBackground: 'rgba(56, 189, 248, 0.25)',
  selectionForeground: '#ffffff',
  black: '#1e293b',
  red: '#f87171',
  green: '#4ade80',
  yellow: '#facc15',
  blue: '#60a5fa',
  magenta: '#c084fc',
  cyan: '#38bdf8',
  white: '#f1f5f9',
  brightBlack: '#64748b',
  brightRed: '#fb7185',
  brightGreen: '#86efac',
  brightYellow: '#fde047',
  brightBlue: '#93c5fd',
  brightMagenta: '#d8b4fe',
  brightCyan: '#67e8f9',
  brightWhite: '#ffffff',
};

export function KubectlTerminalDrawer({
  open,
  minimized = false,
  defaultDockMode = 'docked',
  onMinimize,
  onRestore: _onRestore,
  onClose,
  onOpen,
  clusterId,
  zIndex,
  onFocus,
}: KubectlTerminalDrawerProps) {
  const muiTheme = useTheme();
  const isDark = muiTheme.palette.mode === 'dark';

  const [maximized, setMaximized] = useState<boolean>(false);
  const [dockMode, setDockMode] = useState<'docked' | 'floating'>(defaultDockMode);
  const [dockedHeight, setDockedHeight] = useState<number>(300);
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'provisioning' | 'connected' | 'closed' | 'error'>('connecting');
  const [podName, setPodName] = useState<string | null>(null);

  const terminalRef = useRef<HTMLDivElement>(null);
  const termInstanceRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const resizeHandlerRef = useRef<() => void>(() => { });

  // Keyboard shortcut listener (Ctrl+\ or Ctrl+`) to toggle KubeConsole
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      if ((e.ctrlKey && e.key === '\\') || (e.ctrlKey && e.key === '`')) {
        e.preventDefault();
        if (open) {
          if (!minimized && onMinimize) {
            onMinimize();
          } else if (minimized && onOpen) {
            onOpen();
          } else {
            onClose();
          }
        } else if (onOpen) {
          onOpen();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, minimized, onClose, onOpen, onMinimize]);

  // Main terminal initialization
  useEffect(() => {
    if (!open) return;

    let term: Terminal | null = null;
    let fitAddon: FitAddon | null = null;
    let ws: WebSocket;

    setConnectionStatus('connecting');

    const initTerminal = async () => {
      const { Terminal } = await import('@xterm/xterm');
      const { FitAddon } = await import('@xterm/addon-fit');

      term = new Terminal({
        cursorBlink: true,
        fontFamily: 'ui-monospace, "SF Mono", "Cascadia Code", "Fira Code", Menlo, Monaco, Consolas, monospace',
        fontSize: 13,
        lineHeight: 1.25,
        theme: isDark ? darkTerminalTheme : lightTerminalTheme,
        allowTransparency: true,
      });

      termInstanceRef.current = term;
      fitAddon = new FitAddon();
      fitAddonRef.current = fitAddon;
      term.loadAddon(fitAddon);

      // Handle Escape key inside Xterm to minimize the window
      term.attachCustomKeyEventHandler((event: KeyboardEvent) => {
        if (event.key === 'Escape' && event.type === 'keydown') {
          if (onMinimize) {
            onMinimize();
          } else {
            onClose();
          }
          return false;
        }
        return true;
      });

      if (terminalRef.current) {
        terminalRef.current.innerHTML = '';
        term.open(terminalRef.current);
        fitAddon.fit();
      }

      term.writeln(`\x1b[90mConnecting to KubeConsole on cluster ${clusterId}...\x1b[0m`);

      let backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || '';
      if (
        !backendUrl ||
        backendUrl === 'PLACEHOLDER_NEXT_PUBLIC_BACKEND_URL' ||
        backendUrl === 'http://localhost:8080' ||
        backendUrl.includes('localhost:8080') ||
        backendUrl.includes('ykp-api') ||
        backendUrl.includes('svc.cluster.local')
      ) {
        backendUrl = '';
      }

      const wsHost = backendUrl ? backendUrl.replace(/^https?:\/\//, '').replace(/\/$/, '') : window.location.host;
      const protocol = backendUrl
        ? backendUrl.startsWith('https')
          ? 'wss:'
          : 'ws:'
        : window.location.protocol === 'https:'
          ? 'wss:'
          : 'ws:';

      const wsUrl = `${protocol}//${wsHost}/api/clusters/${clusterId}/shell`;

      ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnectionStatus('provisioning');
        const dims = fitAddon?.proposeDimensions();
        if (dims) {
          ws.send(JSON.stringify({ resize: { cols: dims.cols, rows: dims.rows } }));
        }
      };

      ws.onmessage = (event) => {
        const text = event.data as string;
        const podMatch = text.match(/portlight-shell-[a-zA-Z0-9_-]+/);
        if (podMatch && !podName) {
          setPodName(podMatch[0]);
        }
        if (text.includes('portlight') && (text.includes('$') || text.includes('#'))) {
          setConnectionStatus('connected');
        } else if (text.includes('[OK]') || text.includes('Running')) {
          setConnectionStatus('connected');
        }
        term?.write(text);
      };

      ws.onerror = () => {
        setConnectionStatus('error');
        term?.writeln('\n\x1b[31m[ERROR] Connection to cluster shell failed.\x1b[0m');
      };

      ws.onclose = () => {
        setConnectionStatus('closed');
        term?.writeln('\n\x1b[90mSession ended.\x1b[0m');
      };

      term.onData((data: string) => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(data);
        }
      });

      const handleResize = () => {
        if (fitAddon && term) {
          fitAddon.fit();
          const dims = fitAddon.proposeDimensions();
          if (dims && ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ resize: { cols: dims.cols, rows: dims.rows } }));
          }
        }
      };

      window.addEventListener('resize', handleResize);
      resizeHandlerRef.current = handleResize;

      setTimeout(() => fitAddon?.fit(), 100);
      setTimeout(() => fitAddon?.fit(), 350);
    };

    initTerminal();

    return () => {
      if (ws) ws.close();
      if (term) term.dispose();
      termInstanceRef.current = null;
      window.removeEventListener('resize', resizeHandlerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, clusterId]);

  // Dynamically update terminal theme if mode switches while open
  useEffect(() => {
    if (termInstanceRef.current) {
      termInstanceRef.current.options.theme = isDark ? darkTerminalTheme : lightTerminalTheme;
    }
  }, [isDark]);

  // Re-fit terminal dynamically on window resize or cursor drag expansion
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      fitAddonRef.current?.fit();
    }, 150);

    const termEl = terminalRef.current;
    if (termEl && typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        if (fitAddonRef.current) {
          fitAddonRef.current.fit();
          const term = termInstanceRef.current;
          if (term && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ resize: { cols: term.cols, rows: term.rows } }));
          }
        }
      });
      observer.observe(termEl);
      return () => {
        clearTimeout(timer);
        observer.disconnect();
      };
    }

    return () => clearTimeout(timer);
  }, [maximized, open, dockMode, dockedHeight]);

  // Re-fit and focus terminal when restored from minimized
  useEffect(() => {
    if (open && !minimized) {
      if (terminalRef.current && termInstanceRef.current?.element) {
        if (!terminalRef.current.contains(termInstanceRef.current.element)) {
          terminalRef.current.innerHTML = '';
          terminalRef.current.appendChild(termInstanceRef.current.element);
        }
      }

      const timer1 = setTimeout(() => {
        fitAddonRef.current?.fit();
      }, 50);

      const timer2 = setTimeout(() => {
        fitAddonRef.current?.fit();
        termInstanceRef.current?.focus();
        const dims = fitAddonRef.current?.proposeDimensions();
        if (dims && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ resize: { cols: dims.cols, rows: dims.rows } }));
        }
      }, 180);

      return () => {
        clearTimeout(timer1);
        clearTimeout(timer2);
      };
    }
  }, [open, minimized, maximized, dockMode]);

  const handleStartResize = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dockMode !== 'docked' || maximized) return;
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = dockedHeight;
    setIsResizing(true);

    const onMouseMove = (ev: MouseEvent) => {
      const nextHeight = Math.max(
        180,
        Math.min(Math.round(window.innerHeight * 0.72), startHeight + (startY - ev.clientY))
      );
      setDockedHeight(nextHeight);
    };

    const onMouseUp = () => {
      setIsResizing(false);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      setTimeout(() => fitAddonRef.current?.fit(), 30);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const sendQuickCommand = (cmd: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(cmd + '\r');
    }
  };

  const clearTerminal = () => {
    if (termInstanceRef.current) {
      termInstanceRef.current.clear();
    }
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send('clear\r');
    }
  };

  const [outputCopied, setOutputCopied] = useState(false);
  const handleCopyAllOutput = async () => {
    try {
      let outputText = '';
      if (termInstanceRef.current) {
        const buffer = termInstanceRef.current.buffer.active;
        const lines: string[] = [];
        for (let i = 0; i < buffer.length; i++) {
          const line = buffer.getLine(i);
          if (line) lines.push(line.translateToString(true));
        }
        while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
          lines.pop();
        }
        outputText = lines.join('\n');
      }
      if (!outputText && termInstanceRef.current) {
        termInstanceRef.current.selectAll();
        outputText = termInstanceRef.current.getSelection();
        termInstanceRef.current.clearSelection();
      }
      if (!outputText) {
        outputText = '(No terminal output to copy)';
      }
      const copied = await copyTextToClipboard(outputText);
      if (copied) {
        setOutputCopied(true);
        setTimeout(() => setOutputCopied(false), 2000);
      }
    } catch (e) {
      console.error('Failed to copy terminal output:', e);
    }
  };

  if (!open) return null;

  const isDockedActive = dockMode === 'docked' && !maximized;

  return (
    <Paper
      elevation={0}
      onClick={onFocus}
      sx={
        isDockedActive
          ? {
              flexShrink: 0,
              width: '100%',
              height: dockedHeight,
              borderTop: '1px solid',
              borderColor: 'divider',
              borderRadius: 0,
              display: minimized ? 'none' : 'flex',
              flexDirection: 'column',
              bgcolor: isDark ? '#090d16' : '#ffffff',
              backgroundImage: 'none',
              position: 'relative',
              zIndex: 15,
              userSelect: isResizing ? 'none' : 'auto',
            }
          : {
              position: 'fixed',
              top: maximized ? 0 : '50%',
              left: maximized ? 0 : '50%',
              transform: maximized ? 'none' : 'translate(-50%, -50%)',
              width: maximized ? '100vw' : 'min(1080px, 92vw)',
              height: maximized ? '100vh' : '72vh',
              zIndex: zIndex || 1320,
              borderRadius: maximized ? 0 : 2.5,
              border: maximized ? 'none' : '1px solid',
              borderColor: 'divider',
              boxShadow: isDark
                ? '0 24px 64px rgba(0,0,0,0.75)'
                : '0 20px 50px rgba(15,23,42,0.18)',
              display: minimized ? 'none' : 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              bgcolor: isDark ? '#090d16' : '#ffffff',
              backgroundImage: 'none',
            }
      }
    >
      {/* Top Drag-Resize Handle in Docked Mode */}
      {isDockedActive && (
        <Box
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize terminal workbench"
          onMouseDown={handleStartResize}
          sx={{
            height: 6,
            width: '100%',
            cursor: 'row-resize',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: isResizing ? 'primary.main' : 'transparent',
            '&:hover': {
              bgcolor: isDark ? 'rgba(56,189,248,0.28)' : 'rgba(2,132,199,0.2)',
            },
          }}
        >
          <Box
            sx={{
              width: 36,
              height: 2,
              borderRadius: 1,
              bgcolor: isResizing ? 'primary.contrastText' : 'divider',
            }}
          />
        </Box>
      )}

      {/* Compact 40px Workbench Header Bar */}
      <Box
        sx={{
          minHeight: 40,
          px: 1.75,
          py: 0.5,
          bgcolor: isDark ? '#0f1422' : '#f8fafc',
          color: isDark ? '#f0f6fc' : '#0f172a',
          borderBottom: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 1.5,
          flexShrink: 0,
        }}
      >
        {/* Left: Icon, Title, Cluster & Live Status */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 24,
              height: 24,
              borderRadius: 1.25,
              bgcolor: isDark ? 'rgba(56,189,248,0.14)' : 'rgba(2,132,199,0.1)',
              color: isDark ? '#38bdf8' : '#0284c7',
              flexShrink: 0,
            }}
          >
            <CodeIcon sx={{ fontSize: 15 }} />
          </Box>

          <Typography
            variant="subtitle2"
            sx={{
              fontWeight: 800,
              fontSize: '0.82rem',
              letterSpacing: '-0.015em',
              whiteSpace: 'nowrap',
            }}
          >
            KubeConsole
          </Typography>

          <Chip
            label={clusterId}
            size="small"
            sx={{
              height: 20,
              fontFamily: MONO_FONT_FAMILY,
              fontWeight: 600,
              fontSize: '0.7rem',
              bgcolor: isDark ? 'rgba(255,255,255,0.06)' : '#e2e8f0',
              color: isDark ? '#cbd5e1' : '#334155',
              borderRadius: 1,
            }}
          />

          <Chip
            icon={<CloudQueueIcon sx={{ fontSize: '13px !important', color: 'inherit !important' }} />}
            label={podName ? podName : 'shell pod'}
            size="small"
            sx={{
              height: 20,
              fontFamily: MONO_FONT_FAMILY,
              fontWeight: 600,
              fontSize: '0.7rem',
              bgcolor: isDark ? 'rgba(56, 189, 248, 0.12)' : 'rgba(2, 132, 199, 0.08)',
              color: isDark ? '#38bdf8' : '#0284c7',
              border: '1px solid',
              borderColor: isDark ? 'rgba(56, 189, 248, 0.25)' : 'rgba(2, 132, 199, 0.2)',
              borderRadius: 1,
              display: { xs: 'none', sm: 'inline-flex' },
            }}
          />

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6, ml: 0.25 }}>
            <Box
              sx={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                bgcolor:
                  connectionStatus === 'connected'
                    ? '#22c55e'
                    : connectionStatus === 'provisioning'
                      ? '#eab308'
                      : '#ef4444',
                animation: connectionStatus === 'provisioning' ? 'pulse 1.5s infinite' : 'none',
                '@keyframes pulse': {
                  '0%': { opacity: 0.4 },
                  '50%': { opacity: 1 },
                  '100%': { opacity: 0.4 },
                },
              }}
            />
            <Typography
              variant="caption"
              sx={{
                color: isDark ? '#94a3b8' : '#64748b',
                fontSize: '0.72rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
              }}
            >
              {connectionStatus === 'connected'
                ? 'Ready'
                : connectionStatus === 'provisioning'
                  ? 'Starting...'
                  : connectionStatus === 'connecting'
                    ? 'Connecting...'
                    : 'Disconnected'}
            </Typography>
          </Box>
        </Box>

        {/* Center: SRE Quick kubectl Snippets */}
        <Box sx={{ display: { xs: 'none', lg: 'flex' }, alignItems: 'center', gap: 0.6 }}>
          {[
            {
              label: 'Failing Pods',
              cmd: 'kubectl get pods -A --field-selector=status.phase!=Running,status.phase!=Succeeded',
              icon: <ReportProblemOutlinedIcon sx={{ fontSize: 13 }} />,
            },
            {
              label: 'Top Nodes',
              cmd: 'kubectl top nodes 2>/dev/null || kubectl get nodes -o wide',
              icon: <SpeedOutlinedIcon sx={{ fontSize: 13 }} />,
            },
            {
              label: 'Warnings',
              cmd: 'kubectl get events -A --field-selector=type=Warning --sort-by=.lastTimestamp | tail -n 15',
              icon: <EventNoteOutlinedIcon sx={{ fontSize: 13 }} />,
            },
            {
              label: 'Pods',
              cmd: 'kubectl get pods -A',
              icon: <ViewAgendaOutlinedIcon sx={{ fontSize: 13 }} />,
            },
            {
              label: 'Deployments',
              cmd: 'kubectl get deploy -A',
              icon: <LayersOutlinedIcon sx={{ fontSize: 13 }} />,
            },
          ].map((item) => (
            <Button
              key={item.label}
              size="small"
              onClick={() => sendQuickCommand(item.cmd)}
              startIcon={item.icon}
              sx={{
                height: 24,
                px: 1,
                fontSize: '0.7rem',
                fontWeight: 600,
                textTransform: 'none',
                borderRadius: 1,
                whiteSpace: 'nowrap',
                color: isDark ? '#cbd5e1' : '#475569',
                bgcolor: isDark ? 'rgba(255,255,255,0.04)' : '#ffffff',
                border: '1px solid',
                borderColor: isDark ? 'rgba(255,255,255,0.08)' : '#e2e8f0',
                '&:hover': {
                  bgcolor: isDark ? 'rgba(56,189,248,0.1)' : 'rgba(2,132,199,0.08)',
                  borderColor: isDark ? 'rgba(56,189,248,0.3)' : 'rgba(2,132,199,0.3)',
                  color: isDark ? '#38bdf8' : '#0284c7',
                },
              }}
            >
              {item.label}
            </Button>
          ))}
        </Box>

        {/* Right: Workbench Controls */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.65, flexShrink: 0 }}>
          <Tooltip title={outputCopied ? 'Copied Output to Clipboard!' : 'Copy All Output'}>
            <Button
              size="small"
              onClick={handleCopyAllOutput}
              startIcon={outputCopied ? <CheckIcon sx={{ fontSize: 14 }} /> : <ContentCopyIcon sx={{ fontSize: 14 }} />}
              sx={{
                height: 24,
                color: outputCopied ? '#22c55e' : (isDark ? '#cbd5e1' : '#475569'),
                border: '1px solid',
                borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#cbd5e1',
                borderRadius: 1,
                px: 1,
                fontSize: '0.7rem',
                fontWeight: 600,
                textTransform: 'none',
                bgcolor: outputCopied ? (isDark ? 'rgba(34,197,94,0.12)' : '#f0fdf4') : 'transparent',
                '&:hover': {
                  bgcolor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9',
                },
              }}
            >
              {outputCopied ? 'Copied' : 'Copy'}
            </Button>
          </Tooltip>

          <Tooltip title="Clear Screen (Ctrl+L)">
            <Button
              size="small"
              onClick={clearTerminal}
              startIcon={<DeleteSweepIcon sx={{ fontSize: 14 }} />}
              sx={{
                height: 24,
                color: isDark ? '#cbd5e1' : '#475569',
                border: '1px solid',
                borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#cbd5e1',
                borderRadius: 1,
                px: 1,
                fontSize: '0.7rem',
                fontWeight: 600,
                textTransform: 'none',
                '&:hover': {
                  bgcolor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9',
                },
              }}
            >
              Clear
            </Button>
          </Tooltip>

          <Tooltip title={dockMode === 'docked' ? 'Pop out terminal' : 'Dock terminal to bottom'}>
            <IconButton
              size="small"
              aria-label={dockMode === 'docked' ? 'Pop out terminal' : 'Dock terminal to bottom'}
              onClick={(e) => {
                e.stopPropagation();
                setMaximized(false);
                setDockMode((prev) => (prev === 'docked' ? 'floating' : 'docked'));
              }}
              sx={{
                color: isDark ? '#cbd5e1' : '#475569',
                border: '1px solid',
                borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#cbd5e1',
                borderRadius: 1,
                p: 0.45,
                '&:hover': {
                  bgcolor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9',
                },
              }}
            >
              {dockMode === 'docked' ? <OpenInNewIcon sx={{ fontSize: 15 }} /> : <VerticalAlignBottomIcon sx={{ fontSize: 15 }} />}
            </IconButton>
          </Tooltip>

          <Tooltip title={maximized ? 'Restore Window' : 'Maximize Terminal'}>
            <IconButton
              size="small"
              aria-label={maximized ? 'Restore terminal size' : 'Maximize terminal'}
              onClick={() => setMaximized((prev) => !prev)}
              sx={{
                color: isDark ? '#cbd5e1' : '#475569',
                border: '1px solid',
                borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#cbd5e1',
                borderRadius: 1,
                p: 0.45,
                '&:hover': {
                  bgcolor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9',
                },
              }}
            >
              {maximized ? <FullscreenExitIcon sx={{ fontSize: 15 }} /> : <FullscreenIcon sx={{ fontSize: 15 }} />}
            </IconButton>
          </Tooltip>

          <Tooltip title="Minimize Workbench (Ctrl+\)">
            <IconButton
              size="small"
              aria-label="Minimize terminal"
              onClick={(e) => {
                e.stopPropagation();
                if (onMinimize) onMinimize();
                else onClose();
              }}
              sx={{
                color: isDark ? '#cbd5e1' : '#475569',
                border: '1px solid',
                borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#cbd5e1',
                borderRadius: 1,
                p: 0.45,
                '&:hover': {
                  bgcolor: isDark ? 'rgba(255,255,255,0.06)' : '#f1f5f9',
                },
              }}
            >
              <RemoveIcon sx={{ fontSize: 15 }} />
            </IconButton>
          </Tooltip>

          <Tooltip title="Close Session (Terminates connection)">
            <IconButton
              size="small"
              aria-label="Close terminal session"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              sx={{
                color: isDark ? '#f87171' : '#dc2626',
                border: '1px solid',
                borderColor: isDark ? 'rgba(239, 68, 68, 0.35)' : '#fca5a5',
                borderRadius: 1,
                p: 0.45,
                '&:hover': {
                  bgcolor: 'rgba(239, 68, 68, 0.12)',
                  borderColor: '#ef4444',
                },
              }}
            >
              <CloseIcon sx={{ fontSize: 15 }} />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Persistent Xterm Canvas */}
      <Box sx={{ p: 0, bgcolor: isDark ? '#090d16' : '#ffffff', overflow: 'hidden', flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
        <Box
          ref={terminalRef}
          sx={{
            flexGrow: 1,
            minHeight: 140,
            height: '100%',
            px: 1.75,
            py: 1,
            bgcolor: isDark ? '#090d16' : '#ffffff',
            overflow: 'hidden',
            '& .xterm': {
              height: '100%',
            },
            '& .xterm-viewport': {
              backgroundColor: 'transparent !important',
            },
            '& .xterm-screen': {
              backgroundColor: 'transparent !important',
            },
          }}
        />
      </Box>
    </Paper>
  );
}

// Export both names for maximum compatibility
export { KubectlTerminalDrawer as KubeConsoleDrawer };
