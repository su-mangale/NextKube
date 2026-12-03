'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Collapse,
  FormControlLabel,
  IconButton,
  Paper,
  TextField,
  Tooltip,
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
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import TerminalIcon from '@mui/icons-material/Terminal';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import ExpandLessRoundedIcon from '@mui/icons-material/ExpandLessRounded';
import OpenInFullRoundedIcon from '@mui/icons-material/OpenInFullRounded';
import CloseFullscreenRoundedIcon from '@mui/icons-material/CloseFullscreenRounded';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import BuildRoundedIcon from '@mui/icons-material/BuildRounded';
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import {
  executeAiRemediationRequest,
  previewAiRemediationRequest,
  sendAiDiagnosticChatRequest,
  useResourceDiagnosis,
  verifyAiRemediationRequest,
} from '../api/dashboard.api';
import { useCurrentUser } from '../hooks/use-auth';
import {
  AiDiagnosticChatMessage,
  AiRemediationOption,
  AiRemediationPreviewResult,
  AiRemediationVerifyResult,
} from '../types/dashboard.types';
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
  onRemediationApplied?: () => void;
}

const QUICK_FOLLOW_UPS = [
  'What other better options can solve this?',
  'Increase resource limits or suggest safer probes',
  'How do I prevent this in production?',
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

interface AppliedTimelineEntry {
  title: string;
  actionType: string;
  target: string;
  message: string;
  verification?: AiRemediationVerifyResult;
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
  onRemediationApplied,
}: PodDiagnosticDialogProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const { data: currentUser } = useCurrentUser();
  const isViewer = currentUser?.role === 'viewer';

  const [expanded, setExpanded] = useState<boolean>(false);
  const [evidenceOpen, setEvidenceOpen] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [followUpMessages, setFollowUpMessages] = useState<AiDiagnosticChatMessage[]>([]);
  const [draftInput, setDraftInput] = useState<string>('');
  const [chatSending, setChatSending] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Validation Gate & Post-Fix Verification States
  const [validatingOption, setValidatingOption] = useState<AiRemediationOption | null>(null);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [previewData, setPreviewData] = useState<AiRemediationPreviewResult | null>(null);
  const [riskAck, setRiskAck] = useState<boolean>(false);
  const [executingRemediation, setExecutingRemediation] = useState<boolean>(false);
  const [execError, setExecError] = useState<string | null>(null);
  const [verifyingTarget, setVerifyingTarget] = useState<boolean>(false);
  const [appliedTimeline, setAppliedTimeline] = useState<AppliedTimelineEntry[]>([]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const verifyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: report, isLoading, isFetching, error, refetch } = useResourceDiagnosis(
    clusterId,
    resourceType,
    namespace,
    podName,
    open
  );

  useEffect(() => {
    setFollowUpMessages([]);
    setDraftInput('');
    setChatError(null);
    setEvidenceOpen(false);
    setValidatingOption(null);
    setPreviewData(null);
    setExecError(null);
    setAppliedTimeline([]);
    if (verifyTimerRef.current) clearTimeout(verifyTimerRef.current);
  }, [clusterId, resourceType, namespace, podName]);

  useEffect(() => {
    return () => {
      if (verifyTimerRef.current) clearTimeout(verifyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [followUpMessages, chatSending, validatingOption, appliedTimeline, report?.analyzedAt]);

  if (!open) return null;

  const handleCopyText = (id: string, text: string) => {
    copyToClipboard(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleCopyIncidentReport = () => {
    if (!report) return;
    const lines: string[] = [
      `### Incident Summary — ${resourceLabel} \`${report.podName}\` (${report.namespace})`,
      `- **Status**: ${report.status} | **Severity**: ${report.severity.toUpperCase()}`,
      `- **Model**: ${report.providerName || 'LLM'} / ${report.modelName || 'default'}`,
      '',
      `#### Root Cause`,
      `**${report.rootCause}**`,
      report.explanation,
      '',
      ...(report.keyFindings?.length
        ? ['#### Key Evidence', ...report.keyFindings.map((f) => `- ${f}`), '']
        : []),
      ...(appliedTimeline.length
        ? [
            '#### Remediations Applied & Verified',
            ...appliedTimeline.map(
              (a) =>
                `- **${a.title}** (\`${a.target}\`): ${a.message}${
                  a.verification ? ` → Verification: **${a.verification.statusSummary}** (${a.verification.details})` : ''
                }`
            ),
            '',
          ]
        : []),
      ...(followUpMessages.length
        ? [
            '#### SRE Chat Notes',
            ...followUpMessages.map((m) => `**${m.role === 'user' ? 'Operator' : 'Portlight AI'}:** ${m.content}\n`),
          ]
        : []),
    ];
    handleCopyText('incident', lines.join('\n'));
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
        ...(report.remediations?.length
          ? [`Proposed Remediations: ${report.remediations.map((r) => `${r.title} (${r.actionType})`).join('; ')}`]
          : []),
      ].join('\n')
    : '';

  const handleOpenValidationGate = async (option: AiRemediationOption) => {
    setValidatingOption(option);
    setPreviewLoading(true);
    setPreviewData(null);
    setExecError(null);
    setRiskAck(option.risk === 'low');

    try {
      const preview = await previewAiRemediationRequest(clusterId, option);
      setPreviewData(preview);
    } catch (err: any) {
      setPreviewData({
        success: false,
        dryRunPassed: false,
        dryRunMessage: err?.message || 'Dry-run request failed.',
        gitOpsManaged: false,
        diffLines: [],
        error: err?.message || 'Dry-run request failed.',
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmRemediation = async () => {
    if (!validatingOption || executingRemediation) return;
    setExecutingRemediation(true);
    setExecError(null);
    const chosen = validatingOption;

    try {
      const res = await executeAiRemediationRequest(clusterId, chosen);
      if (!res.success) {
        setExecError(res.error || res.message || 'Remediation failed.');
        setExecutingRemediation(false);
        return;
      }

      const targetLabel = `${res.target.kind} ${res.target.namespace ? `${res.target.namespace}/` : ''}${res.target.name}`;
      const newEntryIdx = appliedTimeline.length;
      setAppliedTimeline((prev) => [
        ...prev,
        {
          title: chosen.title,
          actionType: chosen.actionType,
          target: targetLabel,
          message: res.message,
        },
      ]);
      setValidatingOption(null);
      setPreviewData(null);
      onRemediationApplied?.();

      // Post-remediation auto-verification after 4.5s
      setVerifyingTarget(true);
      if (verifyTimerRef.current) clearTimeout(verifyTimerRef.current);
      verifyTimerRef.current = setTimeout(async () => {
        try {
          const verification = await verifyAiRemediationRequest(clusterId, chosen.target);
          setAppliedTimeline((prev) =>
            prev.map((item, i) => (i === newEntryIdx ? { ...item, verification } : item))
          );
          onRemediationApplied?.();
        } catch {
          // Non-fatal
        } finally {
          setVerifyingTarget(false);
        }
      }, 4500);
    } catch (err: any) {
      setExecError(err?.message || 'Execution failed.');
    } finally {
      setExecutingRemediation(false);
    }
  };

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
        setFollowUpMessages([
          ...nextHistory,
          {
            role: 'assistant',
            content: res.reply,
            remediations: res.remediations,
          },
        ]);
      }
    } catch (err: any) {
      setChatError(err?.message || 'Chat request failed.');
    } finally {
      setChatSending(false);
    }
  };

  const renderRemediationsBlock = (options: AiRemediationOption[], blockKey: string) => {
    if (!options || options.length === 0) return null;
    return (
      <Box sx={{ mt: 1, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
          <BuildRoundedIcon sx={{ fontSize: 14, color: 'primary.main' }} />
          <Typography variant="caption" sx={{ fontWeight: 800, textTransform: 'uppercase', color: 'text.secondary' }}>
            Remediations ({options.length})
          </Typography>
        </Box>
        {options.map((opt) => {
          const isSelected = validatingOption?.id === opt.id;
          return (
            <Paper
              key={`${blockKey}-${opt.id}`}
              elevation={0}
              sx={{
                p: 1.15,
                borderRadius: 1.5,
                border: '1px solid',
                borderColor: isSelected ? 'primary.main' : theme.palette.divider,
                bgcolor: isDark ? '#0b101b' : '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                gap: 0.6,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.65, flexWrap: 'wrap', minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700, fontSize: '0.8rem' }}>
                    {opt.title}
                  </Typography>
                  <Chip
                    size="small"
                    color={opt.risk === 'high' ? 'error' : opt.risk === 'medium' ? 'warning' : 'success'}
                    variant="outlined"
                    label={`${opt.risk.toUpperCase()} RISK`}
                    sx={{ height: 18, fontSize: '0.7rem', fontWeight: 700 }}
                  />
                </Box>
                <Button
                  size="small"
                  variant={isSelected ? 'outlined' : 'contained'}
                  color="primary"
                  onClick={() => handleOpenValidationGate(opt)}
                  sx={{
                    minWidth: 'auto',
                    px: 1.35,
                    py: 0.3,
                    textTransform: 'none',
                    fontWeight: 700,
                    fontSize: '0.74rem',
                    borderRadius: 1.25,
                    flexShrink: 0,
                  }}
                >
                  {isSelected ? 'Validating...' : 'Remediate'}
                </Button>
              </Box>
              {opt.description && (
                <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.45 }}>
                  {opt.description}
                </Typography>
              )}
              {opt.commandPreview && (
                <Typography
                  variant="caption"
                  sx={{
                    fontFamily: MONO_FONT_FAMILY,
                    fontSize: '0.7rem',
                    color: 'text.secondary',
                    bgcolor: isDark ? '#060911' : '#f1f5f9',
                    px: 0.85,
                    py: 0.35,
                    borderRadius: 0.75,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {opt.commandPreview}
                </Typography>
              )}
            </Paper>
          );
        })}
      </Box>
    );
  };

  const eventsCount = report?.eventsSummary?.length || 0;
  const isPodTarget = resourceType.toLowerCase() === 'pod';

  return (
    <Paper
      elevation={16}
      onMouseDown={onFocus}
      role="dialog"
      aria-label={`Portlight AI SRE Chat for ${podName}`}
      sx={{
        position: 'fixed',
        right: { xs: 8, sm: 20 },
        bottom: { xs: 8, sm: 20 },
        width: expanded ? { xs: 'calc(100vw - 16px)', md: 660 } : { xs: 'calc(100vw - 16px)', sm: 470 },
        height: expanded ? 'min(780px, 88vh)' : 'min(640px, 82vh)',
        zIndex: zIndex || 1325,
        borderRadius: 2.5,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        bgcolor: isDark ? '#0b0f19' : '#ffffff',
        border: `1px solid ${theme.palette.divider}`,
        boxShadow: '0 22px 60px rgba(0, 0, 0, 0.42)',
        transition: 'width 180ms ease, height 180ms ease',
      }}
    >
      {/* 1. Clean ChatGPT / Gemini Header */}
      <Box
        sx={{
          px: 1.75,
          py: 1.2,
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
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.65, flexWrap: 'wrap' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
                Portlight AI
              </Typography>
              {report?.modelName && (
                <Chip
                  size="small"
                  color="secondary"
                  variant="outlined"
                  label={report.modelName}
                  sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700, maxWidth: 160 }}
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
            <Tooltip title={copiedId === 'incident' ? 'Copied Incident Summary' : 'Export Incident Summary (Slack / Jira)'}>
              <IconButton
                size="small"
                aria-label="Export incident summary markdown"
                onClick={handleCopyIncidentReport}
              >
                {copiedId === 'incident' ? (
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
          <Tooltip title="Re-run RCA">
            <span>
              <IconButton
                size="small"
                aria-label="Re-run root-cause analysis"
                disabled={isFetching}
                onClick={() => {
                  setFollowUpMessages([]);
                  setAppliedTimeline([]);
                  setValidatingOption(null);
                  setChatError(null);
                  refetch();
                }}
              >
                <RefreshRoundedIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title={expanded ? 'Compact View' : 'Expand Chat'}>
            <IconButton
              size="small"
              aria-label={expanded ? 'Shrink AI chat window' : 'Expand AI chat window'}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? <CloseFullscreenRoundedIcon fontSize="small" /> : <OpenInFullRoundedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
          <IconButton size="small" aria-label="Close Portlight AI chat" onClick={onClose}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      </Box>

      {/* 2. Collapsible Collected Evidence Strip */}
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
              py: 0.7,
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
                <Chip size="small" variant="outlined" label={`${eventsCount} events`} sx={{ height: 20, fontSize: '0.7rem' }} />
              )}
              {isPodTarget && onOpenLogs && (
                <Chip
                  size="small"
                  variant="outlined"
                  icon={<ArticleIcon sx={{ fontSize: 13 }} />}
                  label="Pod Logs"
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

      {/* 3. Conversational Chat Stream */}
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
              Collecting live Kubernetes telemetry &amp; generating RCA + remediations...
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

            {/* Initial RCA Bubble + Remediations */}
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
                  gap: 1.15,
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                  {getSeverityIcon(report.severity)}
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 800, color: getSeverityColor(report.severity), lineHeight: 1.3 }}>
                      {report.rootCause}
                    </Typography>
                    <Typography variant="body2" sx={{ mt: 0.45, fontSize: '0.83rem', lineHeight: 1.5 }}>
                      {report.explanation}
                    </Typography>
                  </Box>
                </Box>

                {report.keyFindings && report.keyFindings.length > 0 && (
                  <Box>
                    <Typography variant="caption" sx={{ fontWeight: 800, textTransform: 'uppercase', color: 'text.secondary' }}>
                      Key Findings
                    </Typography>
                    <Box component="ul" sx={{ m: 0, mt: 0.35, pl: 2, display: 'flex', flexDirection: 'column', gap: 0.3 }}>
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
                      Quick CLI Checks
                    </Typography>
                    <Box sx={{ mt: 0.4, display: 'flex', flexDirection: 'column', gap: 0.45 }}>
                      {report.readOnlyCommands.map((cmd, idx) => (
                        <Box
                          key={idx}
                          sx={{
                            px: 1,
                            py: 0.4,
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

                {report.remediations && report.remediations.length > 0
                  ? renderRemediationsBlock(report.remediations, 'init')
                  : report.suggestedFix?.description && (
                      <Box>
                        <Typography variant="caption" sx={{ fontWeight: 800, textTransform: 'uppercase', color: 'text.secondary' }}>
                          Guidance
                        </Typography>
                        <Typography variant="body2" sx={{ mt: 0.3, fontSize: '0.81rem' }}>
                          {report.suggestedFix.description}
                        </Typography>
                      </Box>
                    )}
              </Paper>
            )}

            {/* Human-in-the-Loop Validation Gate (Dry-Run + GitOps Guard + Visual Diff) */}
            {validatingOption && (
              <Paper
                elevation={0}
                sx={{
                  p: 1.5,
                  borderRadius: 2,
                  border: `1.5px solid ${theme.palette.primary.main}`,
                  bgcolor: isDark ? '#0f1628' : '#f0f7ff',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1.1,
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <VerifiedUserRoundedIcon sx={{ fontSize: 18, color: 'primary.main' }} />
                    <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                      Validate Remediation: {validatingOption.title}
                    </Typography>
                  </Box>
                  <Chip
                    size="small"
                    label={`${validatingOption.target.kind} · ${validatingOption.target.namespace || 'default'}/${validatingOption.target.name}`}
                    sx={{ height: 20, fontSize: '0.7rem', fontFamily: MONO_FONT_FAMILY }}
                  />
                </Box>

                {previewLoading ? (
                  <Box sx={{ py: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <CircularProgress size={16} />
                    <Typography variant="caption" color="text.secondary">
                      Running Kubernetes API dry-run validation &amp; computing diff...
                    </Typography>
                  </Box>
                ) : previewData ? (
                  <>
                    <Alert severity={previewData.dryRunPassed ? 'success' : 'error'} sx={{ borderRadius: 1.5, py: 0.35 }}>
                      {previewData.dryRunMessage}
                    </Alert>

                    {previewData.gitOpsManaged && (
                      <Alert
                        severity="warning"
                        sx={{ borderRadius: 1.5, py: 0.35 }}
                        action={
                          validatingOption.patchYaml && (
                            <Button
                              size="small"
                              color="inherit"
                              onClick={() => handleCopyText('gitops-patch', validatingOption.patchYaml!)}
                              sx={{ textTransform: 'none', fontWeight: 700 }}
                            >
                              {copiedId === 'gitops-patch' ? 'Copied' : 'Copy Git Patch'}
                            </Button>
                          )
                        }
                      >
                        Managed by {previewData.gitOpsOwner || 'GitOps'}. Direct cluster patches may revert on next reconcile.
                      </Alert>
                    )}

                    {previewData.diffLines.length > 0 && (
                      <Box
                        sx={{
                          borderRadius: 1.5,
                          border: `1px solid ${theme.palette.divider}`,
                          bgcolor: isDark ? '#060911' : '#ffffff',
                          maxHeight: 190,
                          overflow: 'auto',
                          fontFamily: MONO_FONT_FAMILY,
                          fontSize: '0.72rem',
                          py: 0.5,
                        }}
                      >
                        {previewData.diffLines.map((line, idx) => (
                          <Box
                            key={idx}
                            sx={{
                              px: 1,
                              py: 0.15,
                              whiteSpace: 'pre',
                              bgcolor:
                                line.type === 'add'
                                  ? alpha('#10b981', 0.14)
                                  : line.type === 'remove'
                                  ? alpha('#ef4444', 0.14)
                                  : 'transparent',
                              color:
                                line.type === 'add'
                                  ? isDark
                                    ? '#6ee7b7'
                                    : '#065f46'
                                  : line.type === 'remove'
                                  ? isDark
                                    ? '#fca5a5'
                                    : '#991b1b'
                                  : 'text.secondary',
                            }}
                          >
                            {line.type === 'add' ? `+ ${line.text}` : line.type === 'remove' ? `- ${line.text}` : `  ${line.text}`}
                          </Box>
                        ))}
                      </Box>
                    )}

                    {validatingOption.risk !== 'low' && (
                      <FormControlLabel
                        control={
                          <Checkbox
                            size="small"
                            checked={riskAck}
                            onChange={(e) => setRiskAck(e.target.checked)}
                          />
                        }
                        label={
                          <Typography variant="caption" sx={{ fontWeight: 600 }}>
                            I reviewed the dry-run &amp; diff and confirm executing this {validatingOption.risk}-risk change.
                          </Typography>
                        }
                      />
                    )}
                  </>
                ) : null}

                {execError && (
                  <Alert severity="error" sx={{ borderRadius: 1.5 }}>
                    {execError}
                  </Alert>
                )}

                {isViewer && (
                  <Alert severity="warning" sx={{ borderRadius: 1.5 }}>
                    Your Viewer role cannot execute cluster remediations.
                  </Alert>
                )}

                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={executingRemediation}
                    onClick={() => {
                      setValidatingOption(null);
                      setPreviewData(null);
                      setExecError(null);
                    }}
                    sx={{ textTransform: 'none', fontWeight: 700 }}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    color="success"
                    disabled={
                      previewLoading ||
                      executingRemediation ||
                      isViewer ||
                      !previewData?.dryRunPassed ||
                      !riskAck
                    }
                    startIcon={executingRemediation ? <CircularProgress size={14} color="inherit" /> : <CheckCircleOutlineIcon fontSize="small" />}
                    onClick={handleConfirmRemediation}
                    sx={{ textTransform: 'none', fontWeight: 700 }}
                  >
                    {executingRemediation ? 'Applying...' : 'Confirm & Remediate'}
                  </Button>
                </Box>
              </Paper>
            )}

            {/* Applied Remediation & Auto-Verification Status Bubbles */}
            {appliedTimeline.map((entry, idx) => (
              <Paper
                key={`applied-${idx}`}
                elevation={0}
                sx={{
                  p: 1.35,
                  borderRadius: 2,
                  border: '1px solid',
                  borderColor: entry.verification
                    ? entry.verification.healthy
                      ? alpha('#10b981', 0.45)
                      : alpha('#f59e0b', 0.45)
                    : alpha(theme.palette.primary.main, 0.35),
                  bgcolor: isDark ? '#0e1726' : '#f8fafc',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 0.65,
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 800, color: 'success.main' }}>
                    Applied: {entry.title}
                  </Typography>
                  <Chip size="small" label={entry.target} sx={{ height: 20, fontSize: '0.7rem', fontFamily: MONO_FONT_FAMILY }} />
                </Box>
                <Typography variant="caption" color="text.secondary">
                  {entry.message}
                </Typography>

                {entry.verification ? (
                  <Alert
                    severity={entry.verification.healthy ? 'success' : 'warning'}
                    sx={{ borderRadius: 1.5, py: 0.35 }}
                    action={
                      !entry.verification.healthy && (
                        <Button
                          size="small"
                          color="inherit"
                          onClick={() =>
                            handleSendFollowUp(
                              `After applying "${entry.title}", verification reported: "${entry.verification?.statusSummary} — ${entry.verification?.details}". What should we try next?`
                            )
                          }
                          sx={{ textTransform: 'none', fontWeight: 700 }}
                        >
                          Ask AI Next Step
                        </Button>
                      )
                    }
                  >
                    <strong>Verification ({entry.verification.statusSummary}):</strong> {entry.verification.details}
                  </Alert>
                ) : verifyingTarget && idx === appliedTimeline.length - 1 ? (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, pt: 0.25 }}>
                    <SyncRoundedIcon sx={{ fontSize: 15, color: 'info.main' }} />
                    <Typography variant="caption" color="text.secondary">
                      Waiting a moment to verify cluster rollout &amp; events...
                    </Typography>
                  </Box>
                ) : null}
              </Paper>
            ))}

            {/* Multi-Turn User & Assistant Chat Bubbles */}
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
                    maxWidth: '92%',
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
                    <>
                      <ChatMarkdownContent
                        content={msg.content}
                        isDark={isDark}
                        copiedId={copiedId}
                        onCopy={handleCopyText}
                        msgPrefix={`turn-${idx}`}
                      />
                      {msg.remediations && msg.remediations.length > 0 &&
                        renderRemediationsBlock(msg.remediations, `turn-${idx}`)}
                    </>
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

      {/* 4. ChatGPT / Gemini Prompt Composer */}
      <Box
        sx={{
          px: 1.5,
          py: 1.15,
          borderTop: `1px solid ${theme.palette.divider}`,
          bgcolor: isDark ? '#0f1422' : '#f8fafc',
          display: 'flex',
          alignItems: 'flex-end',
          gap: 1,
          flexShrink: 0,
        }}
      >
        <TextField
          size="small"
          fullWidth
          multiline
          maxRows={4}
          disabled={!report || report.analysisEngine === 'unconfigured' || chatSending}
          placeholder={
            report?.analysisEngine === 'unconfigured'
              ? 'Configure your LLM API key first to start troubleshooting...'
              : 'Ask Portlight AI anything (alternative fixes, diff explanation, safer rollout)...'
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
              borderRadius: 2,
              fontSize: '0.83rem',
            },
          }}
        />
        <Tooltip title="Send (Enter)">
          <span>
            <IconButton
              color="primary"
              aria-label="Send message to Portlight AI"
              disabled={!draftInput.trim() || chatSending || !report || report.analysisEngine === 'unconfigured'}
              onClick={() => handleSendFollowUp()}
              sx={{
                bgcolor: 'primary.main',
                color: '#ffffff',
                borderRadius: 2,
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
    </Paper>
  );
}
