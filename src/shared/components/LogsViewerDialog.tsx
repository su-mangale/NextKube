'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  IconButton,
  MenuItem,
  Select,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import CheckIcon from '@mui/icons-material/Check';
import ClearIcon from '@mui/icons-material/Clear';
import CloseIcon from '@mui/icons-material/Close';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DataObjectIcon from '@mui/icons-material/DataObject';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowRightIcon from '@mui/icons-material/KeyboardArrowRight';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import RefreshIcon from '@mui/icons-material/Refresh';
import SearchIcon from '@mui/icons-material/Search';
import VerticalAlignBottomIcon from '@mui/icons-material/VerticalAlignBottom';
import ViewSidebarRoundedIcon from '@mui/icons-material/ViewSidebarRounded';
import WrapTextIcon from '@mui/icons-material/WrapText';
import { DraggablePaper } from './DraggablePaper';
import { MONO_FONT_FAMILY } from '../theme/theme';

export interface LogsViewerDialogProps {
  open: boolean;
  maximized: boolean;
  onToggleMaximize: () => void;
  onClose: () => void;
  zIndex?: number;
  onFocusWindow?: () => void;
  resourceType: 'pod' | 'deployment';
  resourceName: string;
  namespace: string;
  containers?: string[];
  selectedContainer: string;
  onSelectContainer: (container: string) => void;
  timeFrame: string;
  previous: boolean;
  onChangeTimeFrame: (tf: string) => void;
  timeMode: 'local' | 'utc';
  onToggleTimeMode: () => void;
  userTimezone: string;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  logsContent: string;
  loading: boolean;
  onRefresh: () => void;
}

type LogSeverity = 'error' | 'warn' | 'info' | 'debug' | 'other';

interface ParsedLogEntry {
  lineNumber: number;
  rawLine: string;
  isPodBanner: boolean;
  podBannerName?: string;
  displayTs: string;
  severity: LogSeverity;
  levelLabel?: string;
  loggerName?: string;
  message: string;
  jsonPayload?: Record<string, unknown>;
}

function formatLogTimestamp(timestampStr: string, mode: 'local' | 'utc'): string {
  try {
    const normalized = timestampStr.includes(' ') && !timestampStr.includes('T')
      ? timestampStr.replace(' ', 'T').replace(',', '.')
      : timestampStr.replace(',', '.');
    const d = new Date(normalized);
    if (isNaN(d.getTime())) return timestampStr;

    if (mode === 'utc') {
      const h = String(d.getUTCHours()).padStart(2, '0');
      const m = String(d.getUTCMinutes()).padStart(2, '0');
      const s = String(d.getUTCSeconds()).padStart(2, '0');
      const ms = String(d.getUTCMilliseconds()).padStart(3, '0');
      return `${h}:${m}:${s}.${ms}`;
    }

    const h = String(d.getHours()).padStart(2, '0');
    const m = String(d.getMinutes()).padStart(2, '0');
    const s = String(d.getSeconds()).padStart(2, '0');
    const ms = String(d.getMilliseconds()).padStart(3, '0');
    return `${h}:${m}:${s}.${ms}`;
  } catch {
    return timestampStr;
  }
}

function detectSeverity(text: string): LogSeverity {
  const trimmed = text.trimStart();
  if (/^[EF]\d{4}\s/.test(trimmed)) return 'error';
  if (/^W\d{4}\s/.test(trimmed)) return 'warn';
  if (/^I\d{4}\s/.test(trimmed)) return 'info';
  const upper = text.toUpperCase();
  if (/\b(ERROR|FATAL|PANIC|CRITICAL|EXCEPTION|TRACEBACK)\b/.test(upper)) return 'error';
  if (/\b(WARN|WARNING)\b/.test(upper)) return 'warn';
  if (/\b(DEBUG|TRACE)\b/.test(upper)) return 'debug';
  if (/\b(INFO|NOTICE)\b/.test(upper)) return 'info';
  return 'other';
}

function parseLogEntry(rawLine: string, idx: number, timeMode: 'local' | 'utc'): ParsedLogEntry {
  if (rawLine.startsWith('==================== [POD:')) {
    const podName = rawLine.replace(/^=+\s*\[POD:\s*/, '').replace(/\]\s*=+$/, '').trim();
    return {
      lineNumber: idx + 1,
      rawLine,
      isPodBanner: true,
      podBannerName: podName,
      displayTs: '',
      severity: 'info',
      message: rawLine,
    };
  }

  const tsMatch = rawLine.match(
    /^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\s+(.*)$/
  );
  const displayTs = tsMatch ? formatLogTimestamp(tsMatch[1], timeMode) : '';
  const bodyText = tsMatch ? tsMatch[2] : rawLine;

  let jsonPayload: Record<string, unknown> | undefined;
  const trimmed = bodyText.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        jsonPayload = parsed as Record<string, unknown>;
      }
    } catch {
      // Fall back to plain log rendering
    }
  }

  if (jsonPayload) {
    const rawLevel = String(
      jsonPayload.levelname || jsonPayload.level || jsonPayload.severity || ''
    ).toUpperCase();
    const loggerName = jsonPayload.name
      ? String(jsonPayload.name)
      : jsonPayload.logger
      ? String(jsonPayload.logger)
      : undefined;
    const rawMsg =
      jsonPayload.message ?? jsonPayload.msg ?? jsonPayload.log ?? bodyText;
    const message = typeof rawMsg === 'string' ? rawMsg : JSON.stringify(rawMsg);
    const severity = detectSeverity(rawLevel || message);
    const tsCandidate =
      !displayTs && (jsonPayload.asctime || jsonPayload.ts || jsonPayload.timestamp)
        ? formatLogTimestamp(
            String(jsonPayload.asctime || jsonPayload.ts || jsonPayload.timestamp),
            timeMode
          )
        : displayTs;

    return {
      lineNumber: idx + 1,
      rawLine,
      isPodBanner: false,
      displayTs: tsCandidate,
      severity,
      levelLabel: rawLevel || (severity !== 'other' ? severity.toUpperCase() : undefined),
      loggerName,
      message,
      jsonPayload,
    };
  }

  const severity = detectSeverity(bodyText);
  return {
    lineNumber: idx + 1,
    rawLine,
    isPodBanner: false,
    displayTs,
    severity,
    levelLabel: severity !== 'other' ? severity.toUpperCase() : undefined,
    message: bodyText,
  };
}

const SEVERITY_BADGE_STYLE: Record<
  LogSeverity,
  { color: string; bg: string; border: string; label: string }
> = {
  error: {
    color: '#fca5a5',
    bg: 'rgba(239, 68, 68, 0.16)',
    border: 'rgba(239, 68, 68, 0.35)',
    label: 'ERR',
  },
  warn: {
    color: '#fcd34d',
    bg: 'rgba(245, 158, 11, 0.15)',
    border: 'rgba(245, 158, 11, 0.35)',
    label: 'WRN',
  },
  info: {
    color: '#7dd3fc',
    bg: 'rgba(56, 189, 248, 0.12)',
    border: 'rgba(56, 189, 248, 0.25)',
    label: 'INF',
  },
  debug: {
    color: '#c4b5fd',
    bg: 'rgba(139, 92, 246, 0.14)',
    border: 'rgba(139, 92, 246, 0.3)',
    label: 'DBG',
  },
  other: {
    color: '#94a3b8',
    bg: 'transparent',
    border: 'transparent',
    label: '',
  },
};

function renderHighlightedText(text: string, searchQuery: string) {
  const tokenRegex = /\b(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS|ERROR|FATAL|WARN|WARNING|INFO|HTTP\/\d\.\d\s+\d{3})\b/g;

  const renderHttpTokens = (segment: string, keyPrefix: string) => {
    const parts = segment.split(tokenRegex);
    return parts.map((token, i) => {
      if (!token) return null;
      if (/^(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)$/.test(token)) {
        return (
          <Box
            component="span"
            key={`${keyPrefix}-m-${i}`}
            sx={{
              color: token === 'DELETE' ? '#fda4af' : '#6ee7b7',
              bgcolor: token === 'DELETE' ? 'rgba(244, 63, 94, 0.14)' : 'rgba(16, 185, 129, 0.14)',
              px: 0.55,
              py: '1px',
              borderRadius: '4px',
              fontWeight: 600,
              fontSize: '0.73rem',
            }}
          >
            {token}
          </Box>
        );
      }
      if (/^HTTP\/\d\.\d\s+[45]\d\d$/.test(token)) {
        return (
          <Box component="span" key={`${keyPrefix}-s-${i}`} sx={{ color: '#fca5a5', fontWeight: 600 }}>
            {token}
          </Box>
        );
      }
      if (/^HTTP\/\d\.\d\s+[23]\d\d$/.test(token)) {
        return (
          <Box component="span" key={`${keyPrefix}-s-${i}`} sx={{ color: '#86efac', fontWeight: 500 }}>
            {token}
          </Box>
        );
      }
      return token;
    });
  };

  if (!searchQuery.trim()) {
    return renderHttpTokens(text, 'plain');
  }

  const escaped = searchQuery.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const qRegex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(qRegex);
  return parts.map((part, idx) =>
    part.toLowerCase() === searchQuery.trim().toLowerCase() ? (
      <Box
        component="mark"
        key={`hl-${idx}`}
        sx={{
          bgcolor: 'rgba(250, 204, 21, 0.32)',
          color: '#fef08a',
          borderRadius: '3px',
          px: '2px',
          fontWeight: 700,
        }}
      >
        {part}
      </Box>
    ) : (
      renderHttpTokens(part, `seg-${idx}`)
    )
  );
}

export function LogsViewerDialog({
  open,
  maximized,
  onToggleMaximize,
  onClose,
  zIndex = 1320,
  onFocusWindow,
  resourceType,
  resourceName,
  namespace,
  containers = [],
  selectedContainer,
  onSelectContainer,
  timeFrame,
  previous,
  onChangeTimeFrame,
  timeMode,
  onToggleTimeMode,
  userTimezone,
  searchQuery,
  onChangeSearchQuery,
  logsContent,
  loading,
  onRefresh,
}: LogsViewerDialogProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'error' | 'warn' | 'info'>('all');
  const [structuredMode, setStructuredMode] = useState<boolean>(true);
  const [wrapLines, setWrapLines] = useState<boolean>(true);
  const [expandedRows, setExpandedRows] = useState<Record<number, boolean>>({});
  const [copied, setCopied] = useState<boolean>(false);

  const parsedEntries = useMemo(() => {
    if (!logsContent) return [];
    const lines = logsContent.split('\n');
    // Trim single trailing empty newline from kube log tail
    if (lines.length > 1 && lines[lines.length - 1] === '') {
      lines.pop();
    }
    return lines.map((line, i) => parseLogEntry(line, i, timeMode));
  }, [logsContent, timeMode]);

  const severityCounts = useMemo(() => {
    let error = 0;
    let warn = 0;
    let info = 0;
    for (const entry of parsedEntries) {
      if (entry.isPodBanner) continue;
      if (entry.severity === 'error') error += 1;
      else if (entry.severity === 'warn') warn += 1;
      else if (entry.severity === 'info') info += 1;
    }
    return { error, warn, info };
  }, [parsedEntries]);

  const visibleEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return parsedEntries.filter((entry) => {
      if (entry.isPodBanner) return !q && severityFilter === 'all';
      if (severityFilter !== 'all' && entry.severity !== severityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        entry.rawLine.toLowerCase().includes(q) ||
        entry.message.toLowerCase().includes(q)
      );
    });
  }, [parsedEntries, searchQuery, severityFilter]);

  const handleCopy = async () => {
    try {
      const text = visibleEntries.map((e) => e.rawLine).join('\n');
      if (!text) return;
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = () => {
    const text = logsContent || visibleEntries.map((e) => e.rawLine).join('\n');
    if (!text) return;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const el = document.createElement('a');
    el.href = url;
    const contSuffix = selectedContainer && selectedContainer !== '__all__' ? `-${selectedContainer}` : '';
    el.download = `${resourceName || 'workload'}${contSuffix}-logs.log`;
    document.body.appendChild(el);
    el.click();
    document.body.removeChild(el);
    URL.revokeObjectURL(url);
  };

  const handleScrollToBottom = () => {
    const node = scrollContainerRef.current;
    if (node) {
      node.scrollTop = node.scrollHeight;
    }
  };

  const toggleExpandRow = (lineNumber: number) => {
    setExpandedRows((prev) => ({ ...prev, [lineNumber]: !prev[lineNumber] }));
  };

  const menuSlotProps = {
    sx: { zIndex: 2100 },
    slotProps: {
      root: { sx: { zIndex: 2100 } },
      paper: {
        sx: {
          zIndex: 2100,
          bgcolor: '#0f1623',
          color: '#e2e8f0',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: 1.5,
          boxShadow: '0 20px 40px -10px rgba(0, 0, 0, 0.85)',
          mt: 0.5,
          '& .MuiMenuItem-root': {
            fontSize: '0.78rem',
            borderRadius: 1,
            mx: 0.5,
            my: 0.2,
            '&:hover': { bgcolor: 'rgba(255,255,255,0.07)' },
            '&.Mui-selected': {
              bgcolor: 'rgba(56, 189, 248, 0.16)',
              color: '#38bdf8',
              fontWeight: 700,
            },
          },
        },
      },
    },
  };

  return (
    <Dialog
      open={open}
      onClose={(_e, reason) => {
        if (reason === 'backdropClick') return;
        onClose();
      }}
      PaperComponent={DraggablePaper}
      maxWidth={maximized ? false : 'lg'}
      fullWidth
      fullScreen={maximized}
      hideBackdrop
      disableEnforceFocus
      sx={{
        zIndex,
        pointerEvents: 'none',
        '& .MuiDialog-container': { pointerEvents: 'none' },
        '& .MuiPaper-root': { pointerEvents: 'auto' },
      }}
      slotProps={{
        paper: {
          onClick: onFocusWindow,
          onMouseDown: onFocusWindow,
          sx: {
            bgcolor: '#0b0f17',
            color: '#e2e8f0',
            backgroundImage: 'none',
            borderRadius: maximized ? 0 : 2.5,
            border: maximized ? 'none' : '1px solid rgba(148, 163, 184, 0.28)',
            overflow: 'hidden',
            height: maximized ? '100vh' : '78vh',
            maxHeight: maximized ? '100vh' : '780px',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 32px 72px -12px rgba(2, 6, 23, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.06)',
          },
        },
      }}
    >
      {/* TIER 1: Crisp Draggable Window Header (Strictly Single-Row, Controls Pinned Right) */}
      <DialogTitle
        sx={{
          bgcolor: '#111622',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          px: 2.25,
          py: 1.25,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
          <Box
            sx={{
              width: 28,
              height: 28,
              borderRadius: 1.25,
              bgcolor: 'rgba(56, 189, 248, 0.12)',
              border: '1px solid rgba(56, 189, 248, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <ReceiptLongIcon sx={{ color: '#38bdf8', fontSize: 16 }} />
          </Box>
          <Typography
            variant="subtitle1"
            sx={{ color: '#f8fafc', fontWeight: 700, fontSize: '0.92rem', whiteSpace: 'nowrap' }}
          >
            {resourceType === 'deployment' ? 'Deployment Logs' : 'Pod Logs'}
          </Typography>
          <Chip
            label={resourceName || 'workload'}
            size="small"
            sx={{
              bgcolor: 'rgba(255,255,255,0.06)',
              color: '#e2e8f0',
              fontFamily: MONO_FONT_FAMILY,
              fontSize: '0.73rem',
              fontWeight: 600,
              height: 22,
              maxWidth: 420,
              borderRadius: 1,
            }}
          />
          <Typography
            variant="caption"
            sx={{
              color: '#94a3b8',
              fontFamily: MONO_FONT_FAMILY,
              fontSize: '0.72rem',
              whiteSpace: 'nowrap',
              display: { xs: 'none', sm: 'inline' },
            }}
          >
            ns/{namespace || 'default'}
          </Typography>
          {(timeFrame === 'pre' || previous) && (
            <Chip
              label="Previous container"
              size="small"
              sx={{
                height: 20,
                fontSize: '0.68rem',
                fontWeight: 700,
                bgcolor: 'rgba(245, 158, 11, 0.16)',
                color: '#fbbf24',
                border: '1px solid rgba(245, 158, 11, 0.35)',
              }}
            />
          )}
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0 }}>
          <Tooltip title="Jump to latest log lines">
            <IconButton
              aria-label="Jump to bottom"
              size="small"
              onClick={handleScrollToBottom}
              sx={{
                color: '#94a3b8',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 1.25,
                p: 0.55,
                '&:hover': { color: '#f8fafc', bgcolor: 'rgba(255,255,255,0.07)' },
              }}
            >
              <VerticalAlignBottomIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>

          <Tooltip title={maximized ? 'Restore window size' : 'Maximize window'}>
            <IconButton
              aria-label={maximized ? 'Restore logs window' : 'Maximize logs window'}
              size="small"
              onClick={onToggleMaximize}
              sx={{
                color: '#94a3b8',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 1.25,
                p: 0.55,
                '&:hover': { color: '#f8fafc', bgcolor: 'rgba(255,255,255,0.07)' },
              }}
            >
              {maximized ? <FullscreenExitIcon sx={{ fontSize: 16 }} /> : <FullscreenIcon sx={{ fontSize: 16 }} />}
            </IconButton>
          </Tooltip>

          <Tooltip title="Close logs window">
            <IconButton
              aria-label="Close logs window"
              size="small"
              onClick={onClose}
              sx={{
                color: '#94a3b8',
                border: '1px solid rgba(255,255,255,0.1)',
                borderRadius: 1.25,
                p: 0.55,
                '&:hover': {
                  color: '#fca5a5',
                  bgcolor: 'rgba(239, 68, 68, 0.16)',
                  borderColor: 'rgba(239, 68, 68, 0.35)',
                },
              }}
            >
              <CloseIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        </Box>
      </DialogTitle>

      {/* TIER 2: Compact Control Strip (All Controls Aligned) */}
      <Box
        sx={{
          bgcolor: '#0e131e',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          px: 2.25,
          py: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
          flexShrink: 0,
        }}
      >
        {/* Left group: Container + Window + Severity Filters */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          {containers.length > 0 && (
            <FormControl size="small" sx={{ minWidth: 150 }}>
              <Select
                value={selectedContainer || containers[0] || ''}
                onChange={(e) => onSelectContainer(e.target.value)}
                displayEmpty
                MenuProps={menuSlotProps}
                renderValue={(val) => (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <ViewSidebarRoundedIcon sx={{ fontSize: 14, color: '#38bdf8' }} />
                    <Typography sx={{ fontSize: '0.75rem', fontWeight: 600, maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {val === '__all__' ? 'All Containers' : val || 'Container'}
                    </Typography>
                    {containers.length > 1 && (
                      <Box
                        component="span"
                        sx={{
                          px: 0.6,
                          py: '1px',
                          borderRadius: '4px',
                          bgcolor: 'rgba(56, 189, 248, 0.16)',
                          color: '#38bdf8',
                          fontSize: '0.65rem',
                          fontWeight: 700,
                        }}
                      >
                        {containers.length}
                      </Box>
                    )}
                  </Box>
                )}
                sx={{
                  height: 30,
                  bgcolor: '#090d14',
                  color: '#e2e8f0',
                  borderRadius: 1.25,
                  '& .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(255,255,255,0.12)' },
                  '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(56, 189, 248, 0.45)' },
                  '& .MuiSvgIcon-root': { color: '#94a3b8', fontSize: 17 },
                }}
              >
                {containers.length > 1 && (
                  <MenuItem value="__all__">All Containers ({containers.length})</MenuItem>
                )}
                {containers.map((c) => (
                  <MenuItem key={c} value={c}>{c}</MenuItem>
                ))}
              </Select>
            </FormControl>
          )}

          <FormControl size="small" sx={{ minWidth: 108 }}>
            <Select
              value={timeFrame}
              onChange={(e) => onChangeTimeFrame(e.target.value)}
              MenuProps={menuSlotProps}
              sx={{
                height: 30,
                bgcolor: '#090d14',
                color: timeFrame === 'pre' ? '#fbbf24' : '#e2e8f0',
                fontSize: '0.75rem',
                fontWeight: 600,
                borderRadius: 1.25,
                '& .MuiOutlinedInput-notchedOutline': {
                  borderColor: timeFrame === 'pre' ? 'rgba(245,158,11,0.45)' : 'rgba(255,255,255,0.12)',
                },
                '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(255,255,255,0.28)' },
                '& .MuiSvgIcon-root': { color: '#94a3b8', fontSize: 17 },
              }}
            >
              <MenuItem value="all">All Logs</MenuItem>
              <MenuItem value="5m">Since 5m</MenuItem>
              <MenuItem value="15m">Since 15m</MenuItem>
              <MenuItem value="30m">Since 30m</MenuItem>
              <MenuItem value="1h">Since 1h</MenuItem>
              <MenuItem value="6h">Since 6h</MenuItem>
              <MenuItem value="24h">Since 24h</MenuItem>
              <Divider sx={{ my: 0.5, borderColor: 'rgba(255,255,255,0.08)' }} />
              <MenuItem value="pre" sx={{ color: '#fbbf24', fontWeight: 700 }}>
                Previous (pre)
              </MenuItem>
            </Select>
          </FormControl>

          {/* Severity quick filters */}
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              bgcolor: '#090d14',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 1.25,
              p: 0.25,
              gap: 0.25,
              height: 30,
            }}
          >
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'error', label: `Err (${severityCounts.error})`, color: '#f87171' },
                { key: 'warn', label: `Warn (${severityCounts.warn})`, color: '#fbbf24' },
                { key: 'info', label: `Info (${severityCounts.info})`, color: '#38bdf8' },
              ] as const
            ).map((item) => {
              const active = severityFilter === item.key;
              return (
                <Button
                  key={item.key}
                  size="small"
                  onClick={() => setSeverityFilter(item.key)}
                  sx={{
                    minWidth: 'auto',
                    px: 1,
                    py: 0.2,
                    height: 24,
                    fontSize: '0.71rem',
                    fontWeight: active ? 700 : 500,
                    textTransform: 'none',
                    borderRadius: 1,
                    color: active ? ('color' in item ? item.color : '#f8fafc') : '#94a3b8',
                    bgcolor: active ? 'rgba(255,255,255,0.09)' : 'transparent',
                    '&:hover': { bgcolor: 'rgba(255,255,255,0.06)' },
                  }}
                >
                  {item.label}
                </Button>
              );
            })}
          </Box>
        </Box>

        {/* Right group: Search + Display Toggles + Actions */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap', flex: { xs: '1 1 100%', md: '0 1 auto' } }}>
          <TextField
            size="small"
            placeholder="Filter logs..."
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            slotProps={{
              input: {
                startAdornment: <SearchIcon sx={{ color: '#64748b', fontSize: 15, mr: 0.5 }} />,
                endAdornment: searchQuery ? (
                  <IconButton
                    aria-label="Clear log filter"
                    size="small"
                    onClick={() => onChangeSearchQuery('')}
                    sx={{ color: '#64748b', p: 0.25, '&:hover': { color: '#f8fafc' } }}
                  >
                    <ClearIcon sx={{ fontSize: 14 }} />
                  </IconButton>
                ) : null,
              },
            }}
            sx={{
              width: { xs: '100%', sm: 200 },
              '& .MuiOutlinedInput-root': {
                bgcolor: '#090d14',
                color: '#e2e8f0',
                fontSize: '0.76rem',
                height: 30,
                borderRadius: 1.25,
                '& fieldset': { borderColor: 'rgba(255,255,255,0.12)' },
                '&:hover fieldset': { borderColor: 'rgba(255,255,255,0.25)' },
              },
            }}
          />

          <Tooltip title={structuredMode ? 'Showing parsed JSON messages (click for raw)' : 'Showing raw log lines (click for structured)'}>
            <Button
              size="small"
              onClick={() => setStructuredMode((v) => !v)}
              startIcon={<DataObjectIcon sx={{ fontSize: 14 }} />}
              sx={{
                height: 30,
                px: 1,
                fontSize: '0.72rem',
                fontWeight: 600,
                textTransform: 'none',
                borderRadius: 1.25,
                color: structuredMode ? '#38bdf8' : '#94a3b8',
                bgcolor: structuredMode ? 'rgba(56, 189, 248, 0.1)' : '#090d14',
                border: '1px solid',
                borderColor: structuredMode ? 'rgba(56, 189, 248, 0.3)' : 'rgba(255,255,255,0.12)',
                whiteSpace: 'nowrap',
              }}
            >
              {structuredMode ? 'Parsed' : 'Raw'}
            </Button>
          </Tooltip>

          <Tooltip title={wrapLines ? 'Line wrap enabled' : 'Single-line horizontal scroll'}>
            <IconButton
              aria-label="Toggle line wrap"
              size="small"
              onClick={() => setWrapLines((v) => !v)}
              sx={{
                height: 30,
                width: 30,
                borderRadius: 1.25,
                color: wrapLines ? '#38bdf8' : '#94a3b8',
                bgcolor: wrapLines ? 'rgba(56, 189, 248, 0.1)' : '#090d14',
                border: '1px solid',
                borderColor: wrapLines ? 'rgba(56, 189, 248, 0.3)' : 'rgba(255,255,255,0.12)',
              }}
            >
              <WrapTextIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>

          <Tooltip title={`Switch timezone (${timeMode === 'local' ? `Local: ${userTimezone}` : 'UTC'})`}>
            <Button
              size="small"
              onClick={onToggleTimeMode}
              startIcon={<AccessTimeIcon sx={{ fontSize: 14 }} />}
              sx={{
                height: 30,
                px: 1,
                fontSize: '0.72rem',
                fontWeight: 600,
                textTransform: 'none',
                borderRadius: 1.25,
                color: '#cbd5e1',
                bgcolor: '#090d14',
                border: '1px solid rgba(255,255,255,0.12)',
                whiteSpace: 'nowrap',
              }}
            >
              {timeMode === 'local' ? 'Local' : 'UTC'}
            </Button>
          </Tooltip>

          <Tooltip title="Refresh logs">
            <IconButton
              aria-label="Refresh logs"
              size="small"
              onClick={onRefresh}
              disabled={loading}
              sx={{
                height: 30,
                width: 30,
                borderRadius: 1.25,
                color: '#cbd5e1',
                bgcolor: '#090d14',
                border: '1px solid rgba(255,255,255,0.12)',
                '&:hover': { bgcolor: 'rgba(255,255,255,0.08)' },
              }}
            >
              <RefreshIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>

          <Tooltip title={copied ? 'Copied!' : 'Copy visible logs'}>
            <IconButton
              aria-label="Copy logs"
              size="small"
              onClick={handleCopy}
              sx={{
                height: 30,
                width: 30,
                borderRadius: 1.25,
                color: copied ? '#4ade80' : '#cbd5e1',
                bgcolor: copied ? 'rgba(34, 197, 94, 0.14)' : '#090d14',
                border: '1px solid',
                borderColor: copied ? 'rgba(34, 197, 94, 0.4)' : 'rgba(255,255,255,0.12)',
                '&:hover': { bgcolor: 'rgba(255,255,255,0.08)' },
              }}
            >
              {copied ? <CheckIcon sx={{ fontSize: 15 }} /> : <ContentCopyIcon sx={{ fontSize: 15 }} />}
            </IconButton>
          </Tooltip>

          <Tooltip title="Download .log file">
            <IconButton
              aria-label="Download logs"
              size="small"
              onClick={handleDownload}
              sx={{
                height: 30,
                width: 30,
                borderRadius: 1.25,
                color: '#cbd5e1',
                bgcolor: '#090d14',
                border: '1px solid rgba(255,255,255,0.12)',
                '&:hover': { bgcolor: 'rgba(255,255,255,0.08)' },
              }}
            >
              <FileDownloadIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* PRO TERMINAL LOG VIEWPORT */}
      <DialogContent
        ref={scrollContainerRef}
        sx={{
          bgcolor: '#090d14',
          color: '#d1d9e6',
          p: 0,
          fontFamily: MONO_FONT_FAMILY,
          fontSize: '0.78rem',
          flexGrow: 1,
          overflowY: 'auto',
          overflowX: wrapLines ? 'hidden' : 'auto',
        }}
      >
        {loading ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', height: '100%', gap: 1.5 }}>
            <CircularProgress size={28} sx={{ color: '#38bdf8' }} />
            <Typography variant="caption" sx={{ color: '#94a3b8' }}>
              Streaming logs from cluster...
            </Typography>
          </Box>
        ) : visibleEntries.length === 0 ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', py: 6, gap: 1.5 }}>
            <Typography variant="body2" sx={{ color: '#94a3b8', fontWeight: 600 }}>
              {searchQuery.trim() || severityFilter !== 'all'
                ? 'No log lines match the active filters.'
                : 'No logs recorded for this container.'}
            </Typography>
            {(searchQuery.trim() || severityFilter !== 'all') && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  onChangeSearchQuery('');
                  setSeverityFilter('all');
                }}
                sx={{ color: '#38bdf8', borderColor: 'rgba(56,189,248,0.35)', textTransform: 'none', fontSize: '0.75rem' }}
              >
                Reset filters
              </Button>
            )}
          </Box>
        ) : (
          <Box sx={{ py: 1 }}>
            {visibleEntries.map((entry) => {
              if (entry.isPodBanner) {
                return (
                  <Box
                    key={entry.lineNumber}
                    sx={{
                      mx: 1.5,
                      my: 1,
                      px: 1.25,
                      py: 0.55,
                      borderRadius: 1,
                      bgcolor: 'rgba(56, 189, 248, 0.08)',
                      border: '1px solid rgba(56, 189, 248, 0.2)',
                      color: '#7dd3fc',
                      fontSize: '0.73rem',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1,
                    }}
                  >
                    <Box component="span" sx={{ color: '#38bdf8' }}>POD</Box>
                    <Box component="span">{entry.podBannerName}</Box>
                  </Box>
                );
              }

              const badge = SEVERITY_BADGE_STYLE[entry.severity];
              const hasJson = Boolean(entry.jsonPayload) && structuredMode;
              const isExpanded = Boolean(expandedRows[entry.lineNumber]);
              const accentColor =
                entry.severity === 'error'
                  ? '#ef4444'
                  : entry.severity === 'warn'
                  ? '#f59e0b'
                  : 'transparent';

              const lineText = hasJson ? entry.message : entry.rawLine.replace(/^\d{4}-\d{2}-\d{2}[T ]\S+\s+/, '');

              return (
                <Box
                  key={entry.lineNumber}
                  sx={{
                    borderLeft: `2px solid ${accentColor}`,
                    bgcolor:
                      entry.severity === 'error'
                        ? 'rgba(239, 68, 68, 0.05)'
                        : entry.severity === 'warn'
                        ? 'rgba(245, 158, 11, 0.035)'
                        : 'transparent',
                    '&:hover': { bgcolor: 'rgba(255, 255, 255, 0.035)' },
                  }}
                >
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 1.25,
                      px: 1.5,
                      py: '4px',
                      lineHeight: 1.55,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {/* Line number gutter */}
                    <Box
                      component="span"
                      sx={{
                        width: 36,
                        textAlign: 'right',
                        color: '#475569',
                        fontSize: '0.7rem',
                        userSelect: 'none',
                        flexShrink: 0,
                        pt: '1px',
                      }}
                    >
                      {entry.lineNumber}
                    </Box>

                    {/* Timestamp */}
                    {entry.displayTs && (
                      <Box
                        component="span"
                        sx={{
                          color: '#64748b',
                          fontSize: '0.73rem',
                          userSelect: 'none',
                          flexShrink: 0,
                          pt: '1px',
                        }}
                      >
                        {entry.displayTs}
                      </Box>
                    )}

                    {/* Severity chip (only rendered when line carries a severity level) */}
                    {badge.label && (
                      <Box
                        component="span"
                        sx={{
                          px: 0.6,
                          py: '1px',
                          borderRadius: '4px',
                          fontSize: '0.66rem',
                          fontWeight: 700,
                          letterSpacing: '0.03em',
                          color: badge.color,
                          bgcolor: badge.bg,
                          border: `1px solid ${badge.border}`,
                          flexShrink: 0,
                          mt: '1px',
                        }}
                      >
                        {badge.label}
                      </Box>
                    )}

                    {/* Structured logger name */}
                    {hasJson && entry.loggerName && (
                      <Box
                        component="span"
                        sx={{
                          color: '#94a3b8',
                          bgcolor: 'rgba(148, 163, 184, 0.1)',
                          px: 0.65,
                          py: '1px',
                          borderRadius: '4px',
                          fontSize: '0.7rem',
                          flexShrink: 0,
                          maxWidth: 160,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {entry.loggerName}
                      </Box>
                    )}

                    {/* Main log message */}
                    <Box
                      component="span"
                      sx={{
                        flex: 1,
                        minWidth: 0,
                        color: '#e2e8f0',
                        whiteSpace: wrapLines ? 'pre-wrap' : 'pre',
                        wordBreak: wrapLines ? 'break-word' : 'normal',
                      }}
                    >
                      {renderHighlightedText(lineText, searchQuery)}
                    </Box>

                    {/* Optional JSON payload expander */}
                    {hasJson && entry.jsonPayload && (
                      <IconButton
                        aria-label="Inspect JSON log fields"
                        size="small"
                        onClick={() => toggleExpandRow(entry.lineNumber)}
                        sx={{
                          p: 0.2,
                          color: isExpanded ? '#38bdf8' : '#64748b',
                          flexShrink: 0,
                          '&:hover': { color: '#e2e8f0' },
                        }}
                      >
                        {isExpanded ? (
                          <KeyboardArrowDownIcon sx={{ fontSize: 16 }} />
                        ) : (
                          <KeyboardArrowRightIcon sx={{ fontSize: 16 }} />
                        )}
                      </IconButton>
                    )}
                  </Box>

                  {/* Expanded JSON detail drawer */}
                  {isExpanded && entry.jsonPayload && (
                    <Box
                      component="pre"
                      sx={{
                        m: 0,
                        ml: 7.5,
                        mr: 2,
                        mb: 0.75,
                        p: 1.25,
                        borderRadius: 1.25,
                        bgcolor: '#0d1421',
                        border: '1px solid rgba(148, 163, 184, 0.16)',
                        color: '#93c5fd',
                        fontSize: '0.72rem',
                        lineHeight: 1.5,
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                        fontFamily: MONO_FONT_FAMILY,
                      }}
                    >
                      {JSON.stringify(entry.jsonPayload, null, 2)}
                    </Box>
                  )}
                </Box>
              );
            })}
          </Box>
        )}
      </DialogContent>

      {/* SLEEK STATUS FOOTER */}
      <DialogActions
        sx={{
          px: 2.25,
          py: 1,
          bgcolor: '#111622',
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 1.5,
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Chip
            label={`${resourceType === 'deployment' ? 'Deployment' : 'Pod'}: ${resourceName || 'unknown'}`}
            size="small"
            sx={{
              bgcolor: 'rgba(56,189,248,0.12)',
              color: '#7dd3fc',
              fontFamily: MONO_FONT_FAMILY,
              fontSize: '0.7rem',
              fontWeight: 600,
              height: 22,
              borderRadius: 1,
            }}
          />
          <Chip
            label={`Namespace: ${namespace || 'default'}`}
            size="small"
            sx={{
              bgcolor: 'rgba(148,163,184,0.1)',
              color: '#cbd5e1',
              fontSize: '0.7rem',
              fontWeight: 600,
              height: 22,
              borderRadius: 1,
            }}
          />
        </Box>

        <Typography
          variant="caption"
          sx={{
            color: '#94a3b8',
            fontFamily: MONO_FONT_FAMILY,
            fontSize: '0.71rem',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {visibleEntries.length === parsedEntries.length
            ? `${parsedEntries.length} lines`
            : `${visibleEntries.length} / ${parsedEntries.length} lines`}{' '}
          · {timeMode === 'local' ? userTimezone : 'UTC'}
        </Typography>
      </DialogActions>
    </Dialog>
  );
}
