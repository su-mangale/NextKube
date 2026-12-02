'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  IconButton,
  Paper,
  Tooltip,
  TextField,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineRounded';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutlineRounded';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CheckIcon from '@mui/icons-material/Check';
import ArticleIcon from '@mui/icons-material/Article';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import TerminalIcon from '@mui/icons-material/Terminal';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import ExpandLessRoundedIcon from '@mui/icons-material/ExpandLessRounded';
import OpenInFullRoundedIcon from '@mui/icons-material/OpenInFullRounded';
import CloseFullscreenRoundedIcon from '@mui/icons-material/CloseFullscreenRounded';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import { sendAiDiagnosticChatRequest, useResourceDiagnosis } from '../api/dashboard.api';
import { AiDiagnosticChatMessage } from '../types/dashboard.types';
import { copyToClipboard } from '../utils/clipboard';
import { MONO_FONT_FAMILY } from '../theme/theme';

export interface PodDiagnosticDialogProps {
  open: boolean;
  onClose: () => void;
  clusterId: string;
  namespace: string;
  podName: string;
  resourceType?: string;
  zIndex?: number;
  onFocus?: () => void;
  onOpenLogs?: (podName: string, namespace: string) => void;
  onConfigureAi?: () => void;
}

const QUICK_FOLLOW_UPS = [
  'What other resolutions are possible?',
  'Explain the root cause and events in simple terms',
  'Give me read-only kubectl checks to confirm',
];

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <Box
          key={`code-${keyIdx++}`}
          component="code"
          sx={{
            px: 0.6,
            py: 0.1,
            borderRadius: 0.75,
            fontFamily: MONO_FONT_FAMILY,
            fontSize: '0.75rem',
            bgcolor: 'action.hover',
          }}
        >
          {token.slice(1, -1)}
        </Box>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <Box key={`bold-${keyIdx++}`} component="strong" sx={{ fontWeight: 700 }}>
          {token.slice(2, -2)}
        </Box>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function ChatMarkdownContent({
  content,
  isDark,
  copiedId,
  onCopy,
  msgPrefix,
}: {
  content: string;
  isDark: boolean;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  msgPrefix: string;
}) {
  const segments = useMemo(() => {
    const res: Array<{ type: 'text' | 'code'; text: string; lang?: string }> = [];
    const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
    let lastIdx = 0;
    let match: RegExpExecArray | null;

    while ((match = fenceRegex.exec(content)) !== null) {
      if (match.index > lastIdx) {
        res.push({ type: 'text', text: content.slice(lastIdx, match.index) });
      }
      res.push({ type: 'code', lang: match[1] || 'text', text: match[2].trimEnd() });
      lastIdx = match.index + match[0].length;
    }
    if (lastIdx < content.length) {
      res.push({ type: 'text', text: content.slice(lastIdx) });
    }
    return res;
  }, [content]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.85 }}>
      {segments.map((seg, segIdx) => {
        if (seg.type === 'code') {
          const copyKey = `${msgPrefix}-code-${segIdx}`;
          return (
            <Box
              key={copyKey}
              sx={{
                position: 'relative',
                borderRadius: 1.5,
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: isDark ? '#060911' : '#f1f5f9',
                overflow: 'hidden',
              }}
            >
              <Box
                sx={{
                  px: 1.1,
                  py: 0.35,
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Typography variant="caption" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem', color: 'text.secondary' }}>
                  {seg.lang}
                </Typography>
                <IconButton
                  size="small"
                  aria-label="Copy code snippet"
                  onClick={() => onCopy(copyKey, seg.text)}
                  sx={{ p: 0.35 }}
                >
                  {copiedId === copyKey ? (
                    <CheckIcon sx={{ fontSize: 14, color: 'success.main' }} />
                  ) : (
                    <ContentCopyIcon sx={{ fontSize: 14 }} />
                  )}
                </IconButton>
              </Box>
              <Box
                component="pre"
                sx={{
                  m: 0,
                  p: 1.15,
                  fontFamily: MONO_FONT_FAMILY,
                  fontSize: '0.73rem',
                  lineHeight: 1.48,
                  overflowX: 'auto',
                  whiteSpace: 'pre',
                }}
              >
                {seg.text}
              </Box>
            </Box>
          );
        }

        const lines = seg.text.split('\n');
        return (
          <Box key={`${msgPrefix}-txt-${segIdx}`} sx={{ display: 'flex', flexDirection: 'column', gap: 0.35 }}>
            {lines.map((rawLine, lineIdx) => {
              const trimmed = rawLine.trim();
              if (!trimmed) return null;

              if (trimmed.startsWith('### ') || trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
                const headingText = trimmed.replace(/^#{1,3}\s+/, '');
                return (
                  <Typography key={lineIdx} variant="body2" sx={{ fontWeight: 800, mt: lineIdx > 0 ? 0.5 : 0 }}>
                    {renderInlineMarkdown(headingText)}
                  </Typography>
                );
              }

              if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || /^\d+\.\s/.test(trimmed)) {
                return (
                  <Box key={lineIdx} sx={{ pl: 1.25, display: 'flex', alignItems: 'flex-start', gap: 0.7 }}>
                    <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.82rem', lineHeight: 1.45 }}>
                      •
                    </Typography>
                    <Typography variant="body2" sx={{ fontSize: '0.82rem', lineHeight: 1.45 }}>
                      {renderInlineMarkdown(trimmed.replace(/^([-*]|\d+\.)\s+/, ''))}
                    </Typography>
                  </Box>
                );
              }

              return (
                <Typography key={lineIdx} variant="body2" sx={{ fontSize: '0.82rem', lineHeight: 1.5 }}>
                  {renderInlineMarkdown(trimmed)}
                </Typography>
              );
            })}
          </Box>
        );
      })}
    </Box>
  );
}

export function PodDiagnosticDialog({
  open,
  onClose,
  clusterId,
  namespace,
  podName,
  resourceType = 'pod',
  zIndex,
  onFocus,
  onOpenLogs,
  onConfigureAi,
}: PodDiagnosticDialogProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const [expanded, setExpanded] = useState<boolean>(false);
  const [evidenceOpen, setEvidenceOpen] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [followUpMessages, setFollowUpMessages] = useState<AiDiagnosticChatMessage[]>([]);
  const [draftInput, setDraftInput] = useState<string>('');
  const [chatSending, setChatSending] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const { data: report, isLoading, isFetching, error, refetch } = useResourceDiagnosis(
    clusterId,
    resourceType,
    namespace,
    podName,
    open
  );

  // Reset follow-up chat thread whenever inspected resource changes
  useEffect(() => {
    setFollowUpMessages([]);
    setDraftInput('');
    setChatError(null);
    setEvidenceOpen(false);
  }, [clusterId, resourceType, namespace, podName]);

  // Auto-scroll chat feed when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [followUpMessages, chatSending, report?.analyzedAt]);

  if (!open) return null;

  const handleCopyText = (id: string, text: string) => {
    copyToClipboard(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleCopyMarkdownReport = () => {
    if (!report) return;
    const lines: string[] = [
      `# NextKube Read-Only AI SRE Diagnosis`,
      `- **Resource**: ${resourceLabel} \`${report.podName}\` (${report.namespace})`,
      `- **Severity**: ${report.severity.toUpperCase()} | **Status**: ${report.status}`,
      `- **Engine**: ${report.analysisEngine === 'llm' ? `${report.providerName || 'LLM'} (${report.modelName || ''})` : report.analysisEngine || 'LLM'}`,
      '',
      `## Root Cause: ${report.rootCause}`,
      report.explanation,
      '',
      ...(report.keyFindings?.length
        ? ['## Key Findings', ...report.keyFindings.map((f) => `- ${f}`), '']
        : []),
      ...(report.readOnlyCommands?.length
        ? ['## Read-Only kubectl Commands', '```bash', ...report.readOnlyCommands, '```', '']
        : []),
      ...(report.suggestedFix?.patchYaml
        ? ['## Advisory YAML (Review Only)', '```yaml', report.suggestedFix.patchYaml, '```', '']
        : []),
      ...(followUpMessages.length
        ? [
            '## Follow-Up Conversation',
            ...followUpMessages.map((m) => `### ${m.role === 'user' ? 'Operator' : 'AI SRE'}\n${m.content}\n`),
          ]
        : []),
    ];
    handleCopyText('markdown', lines.join('\n'));
  };

  const getSeverityIcon = (sev?: string) => {
    switch (sev) {
      case 'critical':
        return <ErrorOutlineIcon sx={{ color: '#ef4444', fontSize: 19 }} />;
      case 'warning':
        return <WarningAmberIcon sx={{ color: '#f59e0b', fontSize: 19 }} />;
      default:
        return <CheckCircleOutlineIcon sx={{ color: '#10b981', fontSize: 19 }} />;
    }
  };

  const getSeverityColor = (sev?: string) => {
    switch (sev) {
      case 'critical':
        return '#ef4444';
      case 'warning':
        return '#f59e0b';
      default:
        return '#10b981';
    }
  };

  const resourceLabel =
    resourceType.toLowerCase() === 'deployment'
      ? 'Deployment'
      : resourceType.toLowerCase() === 'cluster'
      ? 'Cluster Events'
      : resourceType.toLowerCase() === 'pod'
      ? 'Pod'
      : resourceType;

  const initialSummaryText = report
    ? [
        `Root Cause: ${report.rootCause}`,
        `Explanation: ${report.explanation}`,
        ...(report.keyFindings?.length ? [`Findings: ${report.keyFindings.join('; ')}`] : []),
        ...(report.suggestedFix?.description ? [`Advisory: ${report.suggestedFix.description}`] : []),
      ].join('\n')
    : '';

  const handleSendFollowUp = async (textOverride?: string) => {
    const prompt = (textOverride ?? draftInput).trim();
    if (!prompt || chatSending || !report) return;

    const nextHistory: AiDiagnosticChatMessage[] = [
      ...followUpMessages,
      { role: 'user', content: prompt },
    ];
    setFollowUpMessages(nextHistory);
    if (!textOverride) setDraftInput('');
    setChatError(null);
    setChatSending(true);

    try {
      const res = await sendAiDiagnosticChatRequest(clusterId, {
        resourceType: resourceLabel,
        resourceName: podName,
        namespace,
        telemetryContext: report.telemetryContext,
        initialSummary: initialSummaryText,
        messages: nextHistory,
      });

      if (!res.success || !res.reply) {
        setChatError(res.error || 'Failed to get response from LLM.');
      } else {
        setFollowUpMessages([...nextHistory, { role: 'assistant', content: res.reply }]);
      }
    } catch (err: any) {
      setChatError(err?.message || 'Chat request failed.');
    } finally {
      setChatSending(false);
    }
  };

  const eventsCount = report?.eventsSummary?.length || 0;
  const isPodTarget = resourceType.toLowerCase() === 'pod';

  return (
    <Paper
      elevation={16}
      onMouseDown={onFocus}
      role="dialog"
      aria-label={`AI Read-Only Diagnostics Chat for ${podName}`}
      sx={{
        position: 'fixed',
        right: { xs: 8, sm: 20 },
        bottom: { xs: 8, sm: 20 },
        width: expanded ? { xs: 'calc(100vw - 16px)', md: 640 } : { xs: 'calc(100vw - 16px)', sm: 450 },
        height: expanded ? 'min(760px, 88vh)' : 'min(620px, 80vh)',
        zIndex: zIndex || 1325,
        borderRadius: 2.5,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        bgcolor: isDark ? '#0b0f19' : '#ffffff',
        border: `1px solid ${theme.palette.divider}`,
        boxShadow: '0 20px 56px rgba(0, 0, 0, 0.38)',
        transition: 'width 180ms ease, height 180ms ease',
      }}
    >
      {/* 1. Compact Floating Header */}
      <Box
        sx={{
          px: 1.75,
          py: 1.25,
          borderBottom: `1px solid ${theme.palette.divider}`,
          bgcolor: isDark ? '#0f1422' : '#f8fafc',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
          <Box
            sx={{
              p: 0.7,
              borderRadius: 1.5,
              bgcolor: alpha('#8b5cf6', 0.14),
              color: '#8b5cf6',
              display: 'flex',
              flexShrink: 0,
            }}
          >
            <AutoAwesomeIcon sx={{ fontSize: 18 }} />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6, flexWrap: 'wrap' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
                AI SRE Chat
              </Typography>
              <Chip
                size="small"
                color="success"
                variant="outlined"
                icon={<LockOutlinedIcon sx={{ fontSize: 12 }} />}
                label="Read-Only"
                sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700 }}
              />
              {report?.modelName && (
                <Chip
                  size="small"
                  color="secondary"
                  variant="outlined"
                  label={report.modelName}
                  sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700, maxWidth: 150 }}
                />
              )}
            </Box>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{
                fontFamily: MONO_FONT_FAMILY,
                display: 'block',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {resourceLabel} · {namespace ? `${namespace}/` : ''}{podName}
            </Typography>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.25, flexShrink: 0 }}>
          {report && (
            <Tooltip title={copiedId === 'markdown' ? 'Copied Report' : 'Copy Full Report (Markdown)'}>
              <IconButton
                size="small"
                aria-label="Copy diagnostic report markdown"
                onClick={handleCopyMarkdownReport}
              >
                {copiedId === 'markdown' ? (
                  <CheckIcon fontSize="small" color="success" />
                ) : (
                  <ContentCopyIcon fontSize="small" />
                )}
              </IconButton>
            </Tooltip>
          )}
          {onConfigureAi && (
            <Tooltip title="Configure LLM Provider & API Key">
              <IconButton size="small" aria-label="Configure LLM API key" onClick={onConfigureAi}>
                <SettingsRoundedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title="Re-run Diagnosis">
            <span>
              <IconButton
                size="small"
                aria-label="Re-run read-only diagnosis"
                disabled={isFetching}
                onClick={() => {
                  setFollowUpMessages([]);
                  setChatError(null);
                  refetch();
                }}
              >
                <RefreshRoundedIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={expanded ? 'Compact Size' : 'Expand Chat Window'}>
            <IconButton
              size="small"
              aria-label={expanded ? 'Shrink diagnostic chat window' : 'Expand diagnostic chat window'}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? <CloseFullscreenRoundedIcon fontSize="small" /> : <OpenInFullRoundedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
          <IconButton size="small" aria-label="Close AI diagnostic chat" onClick={onClose}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      </Box>

      {/* 2. Collapsible Collected Evidence Bar */}
      {report && (
        <Box
          sx={{
            borderBottom: `1px solid ${theme.palette.divider}`,
            bgcolor: isDark ? 'rgba(255,255,255,0.02)' : '#f8fafc',
            flexShrink: 0,
          }}
        >
          <Box
            component="button"
            type="button"
            onClick={() => setEvidenceOpen((v) => !v)}
            sx={{
              width: '100%',
              border: 0,
              bgcolor: 'transparent',
              color: 'text.primary',
              cursor: 'pointer',
              px: 1.75,
              py: 0.75,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
              '&:hover': { bgcolor: 'action.hover' },
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
              <Inventory2OutlinedIcon sx={{ fontSize: 15, color: 'text.secondary' }} />
              <Typography variant="caption" sx={{ fontWeight: 700 }}>
                Collected Evidence
              </Typography>
              <Chip
                size="small"
                label={report.status}
                sx={{
                  height: 20,
                  fontSize: '0.7rem',
                  fontFamily: MONO_FONT_FAMILY,
                  bgcolor: alpha(getSeverityColor(report.severity), 0.14),
                  color: getSeverityColor(report.severity),
                  fontWeight: 700,
                }}
              />
              {eventsCount > 0 && (
                <Chip
                  size="small"
                  variant="outlined"
                  label={`${eventsCount} events`}
                  sx={{ height: 20, fontSize: '0.7rem' }}
                />
              )}
              {isPodTarget && onOpenLogs && (
                <Chip
                  size="small"
                  variant="outlined"
                  icon={<ArticleIcon sx={{ fontSize: 13 }} />}
                  label="Open Logs"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenLogs(podName, namespace);
                  }}
                  sx={{ height: 20, fontSize: '0.7rem', cursor: 'pointer' }}
                />
              )}
            </Box>
            {evidenceOpen ? <ExpandLessRoundedIcon fontSize="small" /> : <ExpandMoreRoundedIcon fontSize="small" />}
          </Box>

          <Collapse in={evidenceOpen}>
            <Box
              sx={{
                px: 1.75,
                pb: 1.25,
                pt: 0.5,
                maxHeight: 200,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: 0.85,
              }}
            >
              {(report.evidence.containerName ||
                report.evidence.exitCode !== undefined ||
                report.evidence.restartCount !== undefined ||
                report.evidence.memoryLimit) && (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.65 }}>
                  {report.evidence.containerName && (
                    <Chip size="small" label={`Container: ${report.evidence.containerName}`} variant="outlined" sx={{ fontSize: '0.7rem', height: 22 }} />
                  )}
                  {report.evidence.exitCode !== undefined && (
                    <Chip size="small" color="error" label={`Exit: ${report.evidence.exitCode}`} variant="outlined" sx={{ fontSize: '0.7rem', height: 22 }} />
                  )}
                  {report.evidence.restartCount !== undefined && (
                    <Chip size="small" color="warning" label={`Restarts: ${report.evidence.restartCount}`} variant="outlined" sx={{ fontSize: '0.7rem', height: 22 }} />
                  )}
                  {report.evidence.memoryLimit && (
                    <Chip size="small" label={`Mem: ${report.evidence.memoryLimit}`} variant="outlined" sx={{ fontSize: '0.7rem', height: 22 }} />
                  )}
                </Box>
              )}

              {report.eventsSummary && report.eventsSummary.length > 0 && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                  {report.eventsSummary.slice(0, 6).map((ev, idx) => (
                    <Box
                      key={idx}
                      sx={{
                        p: 0.75,
                        borderRadius: 1,
                        border: `1px solid ${theme.palette.divider}`,
                        bgcolor: isDark ? '#0b0f19' : '#ffffff',
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
                        <Chip
                          size="small"
                          color={ev.type === 'Warning' ? 'warning' : 'default'}
                          label={ev.reason}
                          sx={{ height: 18, fontSize: '0.7rem', fontWeight: 700 }}
                        />
                        {ev.involvedObject && (
                          <Typography variant="caption" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 600 }}>
                            {ev.involvedObject}
                          </Typography>
                        )}
                      </Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
                        {ev.message}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              )}

              {report.evidence.relevantLogSnippet && (
                <Box
                  component="pre"
                  sx={{
                    m: 0,
                    p: 1,
                    borderRadius: 1,
                    bgcolor: isDark ? '#060911' : '#f1f5f9',
                    border: `1px solid ${theme.palette.divider}`,
                    fontFamily: MONO_FONT_FAMILY,
                    fontSize: '0.72rem',
                    overflowX: 'auto',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {report.evidence.relevantLogSnippet}
                </Box>
              )}
            </Box>
          </Collapse>
        </Box>
      )}

      {/* 3. Scrollable Conversation Feed */}
      <Box
        sx={{
          flex: 1,
          overflowY: 'auto',
          p: 1.75,
          display: 'flex',
          flexDirection: 'column',
          gap: 1.5,
        }}
      >
        {isLoading ? (
          <Box sx={{ py: 6, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1.5 }}>
            <CircularProgress color="secondary" size={32} />
            <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
              Collecting live Kubernetes telemetry &amp; diagnosing {resourceLabel}...
            </Typography>
          </Box>
        ) : error ? (
          <Alert severity="error" sx={{ borderRadius: 2 }}>
            Failed to diagnose {resourceLabel}: {(error as Error).message}
          </Alert>
        ) : report ? (
          <>
            {(report.requiresConfiguration || report.analysisEngine === 'unconfigured') && (
              <Paper
                elevation={0}
                sx={{
                  p: 2,
                  borderRadius: 2,
                  border: `1px solid ${alpha('#f59e0b', 0.4)}`,
                  bgcolor: alpha('#f59e0b', 0.06),
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1.25,
                }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: 'warning.main' }}>
                  {report.rootCause}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {report.explanation}
                </Typography>
                {onConfigureAi && (
                  <Button
                    variant="contained"
                    color="primary"
                    size="small"
                    startIcon={<SettingsRoundedIcon />}
                    onClick={onConfigureAi}
                    sx={{ alignSelf: 'flex-start', textTransform: 'none', fontWeight: 700 }}
                  >
                    Configure LLM API Key
                  </Button>
                )}
              </Paper>
            )}

            {report.analysisEngine === 'error' && (
              <Alert
                severity="error"
                sx={{ borderRadius: 2 }}
                action={
                  <Box sx={{ display: 'flex', gap: 0.75 }}>
                    <Button size="small" color="inherit" onClick={() => refetch()} sx={{ textTransform: 'none', fontWeight: 700 }}>
                      Retry
                    </Button>
                    {onConfigureAi && (
                      <Button size="small" color="inherit" variant="outlined" onClick={onConfigureAi} sx={{ textTransform: 'none', fontWeight: 700 }}>
                        Settings
                      </Button>
                    )}
                  </Box>
                }
              >
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {report.rootCause}
                </Typography>
                <Typography variant="caption">
                  {report.llmError || report.explanation}
                </Typography>
              </Alert>
            )}

            {/* Initial Assistant Diagnosis Bubble */}
            {report.analysisEngine === 'llm' && (
              <Paper
                elevation={0}
                sx={{
                  p: 1.5,
                  borderRadius: 2,
                  border: `1px solid ${alpha(getSeverityColor(report.severity), 0.35)}`,
                  bgcolor: isDark ? '#111726' : '#f8fafc',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1.25,
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                  {getSeverityIcon(report.severity)}
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 800, color: getSeverityColor(report.severity), lineHeight: 1.3 }}>
                      {report.rootCause}
                    </Typography>
                    <Typography variant="body2" sx={{ mt: 0.5, fontSize: '0.83rem', lineHeight: 1.5 }}>
                      {report.explanation}
                    </Typography>
                  </Box>
                </Box>

                {report.keyFindings && report.keyFindings.length > 0 && (
                  <Box>
                    <Typography variant="caption" sx={{ fontWeight: 800, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Key Findings
                    </Typography>
                    <Box component="ul" sx={{ m: 0, mt: 0.4, pl: 2, display: 'flex', flexDirection: 'column', gap: 0.35 }}>
                      {report.keyFindings.map((finding, i) => (
                        <Typography key={i} component="li" variant="body2" sx={{ fontSize: '0.81rem' }}>
                          {finding}
                        </Typography>
                      ))}
                    </Box>
                  </Box>
                )}

                {report.readOnlyCommands && report.readOnlyCommands.length > 0 && (
                  <Box>
                    <Typography variant="caption" sx={{ fontWeight: 800, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Read-Only Checks
                    </Typography>
                    <Box sx={{ mt: 0.5, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                      {report.readOnlyCommands.map((cmd, idx) => (
                        <Box
                          key={idx}
                          sx={{
                            px: 1,
                            py: 0.45,
                            borderRadius: 1,
                            border: `1px solid ${theme.palette.divider}`,
                            bgcolor: isDark ? '#060911' : '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 0.75,
                          }}
                        >
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.65, minWidth: 0 }}>
                            <TerminalIcon sx={{ fontSize: 14, color: 'text.secondary', flexShrink: 0 }} />
                            <Typography
                              variant="caption"
                              sx={{
                                fontFamily: MONO_FONT_FAMILY,
                                fontSize: '0.72rem',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {cmd}
                            </Typography>
                          </Box>
                          <IconButton
                            size="small"
                            aria-label={`Copy command ${cmd}`}
                            onClick={() => handleCopyText(`init-cmd-${idx}`, cmd)}
                            sx={{ p: 0.35 }}
                          >
                            {copiedId === `init-cmd-${idx}` ? (
                              <CheckIcon sx={{ fontSize: 14, color: 'success.main' }} />
                            ) : (
                              <ContentCopyIcon sx={{ fontSize: 14 }} />
                            )}
                          </IconButton>
                        </Box>
                      ))}
                    </Box>
                  </Box>
                )}

                {(report.suggestedFix?.description || report.suggestedFix?.patchYaml) && (
                  <Box>
                    <Typography variant="caption" sx={{ fontWeight: 800, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Advisory Resolution (Review Only)
                    </Typography>
                    <Typography variant="body2" sx={{ mt: 0.35, fontSize: '0.81rem' }}>
                      {report.suggestedFix.description}
                    </Typography>
                    {report.recommendedSteps && report.recommendedSteps.length > 0 && (
                      <Box component="ol" sx={{ m: 0, mt: 0.5, pl: 2.25, display: 'flex', flexDirection: 'column', gap: 0.3 }}>
                        {report.recommendedSteps.map((step, idx) => (
                          <Typography key={idx} component="li" variant="body2" color="text.secondary" sx={{ fontSize: '0.8rem' }}>
                            {step}
                          </Typography>
                        ))}
                      </Box>
                    )}
                    {report.suggestedFix.patchYaml && (
                      <Box sx={{ mt: 0.85, position: 'relative' }}>
                        <Box
                          component="pre"
                          sx={{
                            m: 0,
                            p: 1.15,
                            borderRadius: 1.5,
                            bgcolor: isDark ? '#060911' : '#ffffff',
                            border: `1px solid ${theme.palette.divider}`,
                            fontFamily: MONO_FONT_FAMILY,
                            fontSize: '0.72rem',
                            overflowX: 'auto',
                            whiteSpace: 'pre',
                          }}
                        >
                          {report.suggestedFix.patchYaml}
                        </Box>
                        <IconButton
                          size="small"
                          aria-label="Copy advisory YAML"
                          onClick={() => handleCopyText('init-yaml', report.suggestedFix.patchYaml!)}
                          sx={{
                            position: 'absolute',
                            top: 6,
                            right: 6,
                            bgcolor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                          }}
                        >
                          {copiedId === 'init-yaml' ? (
                            <CheckIcon sx={{ fontSize: 14, color: 'success.main' }} />
                          ) : (
                            <ContentCopyIcon sx={{ fontSize: 14 }} />
                          )}
                        </IconButton>
                      </Box>
                    )}
                  </Box>
                )}
              </Paper>
            )}

            {/* Multi-Turn User & AI Chat Bubbles */}
            {followUpMessages.map((msg, idx) => (
              <Box
                key={idx}
                sx={{
                  display: 'flex',
                  justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
                }}
              >
                <Paper
                  elevation={0}
                  sx={{
                    maxWidth: '90%',
                    px: 1.5,
                    py: 1.15,
                    borderRadius: 2,
                    border: '1px solid',
                    borderColor:
                      msg.role === 'user'
                        ? alpha(theme.palette.primary.main, 0.35)
                        : theme.palette.divider,
                    bgcolor:
                      msg.role === 'user'
                        ? alpha(theme.palette.primary.main, isDark ? 0.16 : 0.08)
                        : isDark
                        ? '#111726'
                        : '#f8fafc',
                  }}
                >
                  {msg.role === 'user' ? (
                    <Typography variant="body2" sx={{ fontSize: '0.83rem', whiteSpace: 'pre-wrap' }}>
                      {msg.content}
                    </Typography>
                  ) : (
                    <ChatMarkdownContent
                      content={msg.content}
                      isDark={isDark}
                      copiedId={copiedId}
                      onCopy={handleCopyText}
                      msgPrefix={`turn-${idx}`}
                    />
                  )}
                </Paper>
              </Box>
            ))}

            {chatSending && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, pl: 0.5 }}>
                <CircularProgress size={16} color="secondary" />
                <Typography variant="caption" color="text.secondary">
                  Thinking...
                </Typography>
              </Box>
            )}

            {chatError && (
              <Alert severity="error" onClose={() => setChatError(null)} sx={{ borderRadius: 1.5 }}>
                {chatError}
              </Alert>
            )}

            {/* Quick Follow-Up Suggestions */}
            {report.analysisEngine === 'llm' && !chatSending && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.65, pt: 0.25 }}>
                {QUICK_FOLLOW_UPS.map((suggestion) => (
                  <Chip
                    key={suggestion}
                    size="small"
                    clickable
                    variant="outlined"
                    label={suggestion}
                    onClick={() => handleSendFollowUp(suggestion)}
                    sx={{ height: 24, fontSize: '0.72rem', fontWeight: 600 }}
                  />
                ))}
              </Box>
            )}
          </>
        ) : null}

        <div ref={messagesEndRef} />
      </Box>

      {/* 4. Bottom Follow-Up Chat Composer */}
      <Box
        sx={{
          px: 1.5,
          py: 1.25,
          borderTop: `1px solid ${theme.palette.divider}`,
          bgcolor: isDark ? '#0f1422' : '#f8fafc',
          display: 'flex',
          flexDirection: 'column',
          gap: 0.6,
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1 }}>
          <TextField
            size="small"
            fullWidth
            multiline
            maxRows={4}
            disabled={!report || report.analysisEngine === 'unconfigured' || chatSending}
            placeholder={
              report?.analysisEngine === 'unconfigured'
                ? 'Configure your LLM API key first to ask follow-up questions...'
                : 'Ask a follow-up (e.g. alternative fixes, safe checks, edge cases)...'
            }
            value={draftInput}
            onChange={(e) => setDraftInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendFollowUp();
              }
            }}
            sx={{
              '& .MuiInputBase-root': {
                bgcolor: isDark ? '#0b0f19' : '#ffffff',
                borderRadius: 1.75,
                fontSize: '0.82rem',
              },
            }}
          />
          <Tooltip title="Send message (Enter)">
            <span>
              <IconButton
                color="primary"
                aria-label="Send follow-up question to AI SRE"
                disabled={!draftInput.trim() || chatSending || !report || report.analysisEngine === 'unconfigured'}
                onClick={() => handleSendFollowUp()}
                sx={{
                  bgcolor: 'primary.main',
                  color: '#ffffff',
                  borderRadius: 1.75,
                  width: 38,
                  height: 38,
                  '&:hover': { bgcolor: 'primary.dark' },
                  '&.Mui-disabled': { bgcolor: 'action.disabledBackground', color: 'action.disabled' },
                }}
              >
                <SendRoundedIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Box>

        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
          Read-only telemetry session · AI cannot edit, apply, restart, or exec on your cluster
        </Typography>
      </Box>
    </Paper>
  );
}
