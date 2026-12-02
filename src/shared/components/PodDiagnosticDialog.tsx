'use client';

import React, { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  Chip,
  Button,
  IconButton,
  CircularProgress,
  Paper,
  Alert,
  Tooltip,
  useTheme,
  alpha,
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
import { useResourceDiagnosis } from '../api/dashboard.api';
import { copyToClipboard } from '../utils/clipboard';
import { MONO_FONT_FAMILY } from '../theme/theme';

export interface PodDiagnosticDialogProps {
  open: boolean;
  onClose: () => void;
  clusterId: string;
  namespace: string;
  podName: string;
  resourceType?: 'pod' | 'deployment' | 'cluster';
  zIndex?: number;
  onFocus?: () => void;
  onOpenLogs?: (podName: string, namespace: string) => void;
  onConfigureAi?: () => void;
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

  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { data: report, isLoading, isFetching, error, refetch } = useResourceDiagnosis(
    clusterId,
    resourceType,
    namespace,
    podName,
    open
  );

  const handleCopyText = (id: string, text: string) => {
    copyToClipboard(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
  };

  const handleCopyMarkdownReport = () => {
    if (!report) return;
    const lines: string[] = [
      `# NextKube Read-Only Diagnostic Report`,
      `- **Resource**: ${resourceType.toUpperCase()} \`${report.podName}\` (${report.namespace})`,
      `- **Severity**: ${report.severity.toUpperCase()} | **Status**: ${report.status}`,
      `- **Engine**: ${report.analysisEngine === 'llm' ? `LLM (${report.providerName || ''}/${report.modelName || ''})` : 'Deterministic Rules'}`,
      `- **Analyzed At**: ${report.analyzedAt}`,
      '',
      `## Root Cause: ${report.rootCause}`,
      report.explanation,
      '',
      ...(report.keyFindings?.length
        ? ['## Key Findings', ...report.keyFindings.map((f) => `- ${f}`), '']
        : []),
      ...(report.recommendedSteps?.length
        ? ['## Recommended Operator Verification Steps', ...report.recommendedSteps.map((s, idx) => `${idx + 1}. ${s}`), '']
        : []),
      ...(report.readOnlyCommands?.length
        ? ['## Read-Only kubectl Commands', '```bash', ...report.readOnlyCommands, '```', '']
        : []),
      ...(report.suggestedFix?.description
        ? ['## Advisory Remediation Guidance (Not Auto-Applied)', report.suggestedFix.description, '']
        : []),
      ...(report.suggestedFix?.patchYaml
        ? ['```yaml', report.suggestedFix.patchYaml, '```', '']
        : []),
    ];
    handleCopyText('markdown', lines.join('\n'));
  };

  const getSeverityIcon = (sev?: string) => {
    switch (sev) {
      case 'critical':
        return <ErrorOutlineIcon sx={{ color: '#ef4444', fontSize: 22 }} />;
      case 'warning':
        return <WarningAmberIcon sx={{ color: '#f59e0b', fontSize: 22 }} />;
      default:
        return <CheckCircleOutlineIcon sx={{ color: '#10b981', fontSize: 22 }} />;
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
    resourceType === 'deployment'
      ? 'Deployment'
      : resourceType === 'cluster'
      ? 'Cluster Events'
      : 'Pod';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      onMouseDown={onFocus}
      maxWidth="md"
      fullWidth
      sx={zIndex ? { zIndex } : undefined}
      slotProps={{
        paper: {
          sx: {
            borderRadius: 2.5,
            bgcolor: isDark ? '#0b0f19' : '#ffffff',
            border: `1px solid ${theme.palette.divider}`,
            boxShadow: '0 24px 64px rgba(0,0,0,0.45)',
          },
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
          pb: 1.5,
          borderBottom: `1px solid ${theme.palette.divider}`,
          bgcolor: isDark ? '#0f1422' : '#f8fafc',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <Box
            sx={{
              p: 0.9,
              borderRadius: 1.75,
              bgcolor: alpha('#8b5cf6', 0.14),
              color: '#8b5cf6',
              display: 'flex',
            }}
          >
            <AutoAwesomeIcon sx={{ fontSize: 21 }} />
          </Box>
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.85, flexWrap: 'wrap' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
                AI {resourceLabel} Diagnostics
              </Typography>
              <Chip
                size="small"
                color="success"
                variant="outlined"
                icon={<LockOutlinedIcon sx={{ fontSize: 13 }} />}
                label="Read-Only Analysis"
                sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700 }}
              />
              {report && (
                <Chip
                  size="small"
                  color={
                    report.analysisEngine === 'llm'
                      ? 'secondary'
                      : report.analysisEngine === 'error'
                      ? 'error'
                      : 'warning'
                  }
                  label={
                    report.analysisEngine === 'llm'
                      ? `LLM: ${report.providerName || 'BYOK'} · ${report.modelName || 'model'}`
                      : report.analysisEngine === 'error'
                      ? `LLM Error (${report.providerName || 'BYOK'})`
                      : 'LLM Key Required'
                  }
                  sx={{ height: 22, fontSize: '0.7rem', fontWeight: 700 }}
                />
              )}
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ fontFamily: MONO_FONT_FAMILY }}>
              {namespace} / {podName}
            </Typography>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          {onConfigureAi && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<SettingsRoundedIcon sx={{ fontSize: 15 }} />}
              onClick={onConfigureAi}
              sx={{ textTransform: 'none', fontWeight: 700, fontSize: '0.74rem', borderRadius: 1.5 }}
            >
              Configure LLM
            </Button>
          )}
          <Tooltip title="Re-run Read-Only Diagnosis">
            <span>
              <IconButton
                size="small"
                aria-label="Re-run read-only diagnosis"
                disabled={isFetching}
                onClick={() => refetch()}
              >
                <RefreshRoundedIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
          <IconButton size="small" aria-label="Close diagnostic report" onClick={onClose}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent sx={{ p: 3 }}>
        {isLoading ? (
          <Box sx={{ py: 6, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
            <CircularProgress color="secondary" size={38} />
            <Typography variant="body2" color="text.secondary">
              Inspecting live Kubernetes events, resource telemetry, and redacted logs...
            </Typography>
          </Box>
        ) : error ? (
          <Alert severity="error" sx={{ borderRadius: 2 }}>
            Failed to run diagnostic analysis: {(error as Error).message}
          </Alert>
        ) : report ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.25 }}>
            <Alert severity="info" icon={<LockOutlinedIcon fontSize="small" />} sx={{ borderRadius: 2 }}>
              {report.readOnlyNotice ||
                'Strictly Read-Only Mode: This report provides root-cause insights and advisory recommendations without modifying cluster state.'}
            </Alert>

            {report.llmWarning && (
              <Alert severity="warning" sx={{ borderRadius: 2 }}>
                {report.llmWarning}
              </Alert>
            )}

            {(report.requiresConfiguration || report.analysisEngine === 'unconfigured') && (
              <Paper
                elevation={0}
                sx={{
                  p: 2.25,
                  borderRadius: 2,
                  border: `1px solid ${alpha('#f59e0b', 0.4)}`,
                  bgcolor: alpha('#f59e0b', 0.06),
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 1.5,
                }}
              >
                <Box sx={{ flex: 1, minWidth: 220 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 800, color: 'warning.main' }}>
                    {report.rootCause}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4 }}>
                    {report.explanation}
                  </Typography>
                </Box>
                {onConfigureAi && (
                  <Button
                    variant="contained"
                    color="primary"
                    size="small"
                    startIcon={<SettingsRoundedIcon />}
                    onClick={onConfigureAi}
                    sx={{ textTransform: 'none', fontWeight: 700 }}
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
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <Button size="small" color="inherit" onClick={() => refetch()} sx={{ textTransform: 'none', fontWeight: 700 }}>
                      Retry
                    </Button>
                    {onConfigureAi && (
                      <Button size="small" color="inherit" variant="outlined" onClick={onConfigureAi} sx={{ textTransform: 'none', fontWeight: 700 }}>
                        Configure LLM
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

            {report.analysisEngine === 'llm' && (
              <Paper
                elevation={0}
                sx={{
                  p: 2.25,
                  borderRadius: 2,
                  border: `1px solid ${alpha(getSeverityColor(report.severity), 0.35)}`,
                  bgcolor: alpha(getSeverityColor(report.severity), 0.06),
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
                  <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5, flex: 1 }}>
                    {getSeverityIcon(report.severity)}
                    <Box>
                      <Typography variant="subtitle1" sx={{ fontWeight: 800, color: getSeverityColor(report.severity), lineHeight: 1.25 }}>
                        {report.rootCause}
                      </Typography>
                      <Typography variant="body2" sx={{ mt: 0.75, color: 'text.primary', lineHeight: 1.55 }}>
                        {report.explanation}
                      </Typography>
                    </Box>
                  </Box>
                  <Chip
                    size="small"
                    label={report.status}
                    sx={{
                      fontWeight: 800,
                      fontFamily: MONO_FONT_FAMILY,
                      fontSize: '0.72rem',
                      bgcolor: alpha(getSeverityColor(report.severity), 0.14),
                      color: getSeverityColor(report.severity),
                    }}
                  />
                </Box>
              </Paper>
            )}

            {/* Key Findings */}
            {report.keyFindings && report.keyFindings.length > 0 && (
              <Box>
                <Typography variant="caption" sx={{ fontWeight: 800, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Observed Findings
                </Typography>
                <Box component="ul" sx={{ m: 0, mt: 0.75, pl: 2.25, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                  {report.keyFindings.map((finding, i) => (
                    <Typography key={i} component="li" variant="body2" sx={{ color: 'text.primary', fontSize: '0.84rem' }}>
                      {finding}
                    </Typography>
                  ))}
                </Box>
              </Box>
            )}

            {/* Telemetry Evidence Chips */}
            {(report.evidence.containerName ||
              report.evidence.exitCode !== undefined ||
              report.evidence.restartCount !== undefined ||
              report.evidence.memoryLimit ||
              report.evidence.failedEvent) && (
              <Box>
                <Typography variant="caption" sx={{ fontWeight: 800, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Technical Evidence
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 0.85 }}>
                  {report.evidence.containerName && (
                    <Chip size="small" label={`Container: ${report.evidence.containerName}`} variant="outlined" sx={{ fontSize: '0.74rem' }} />
                  )}
                  {report.evidence.exitCode !== undefined && (
                    <Chip size="small" color="error" label={`Exit Code: ${report.evidence.exitCode}`} variant="outlined" sx={{ fontSize: '0.74rem' }} />
                  )}
                  {report.evidence.restartCount !== undefined && (
                    <Chip size="small" color="warning" label={`Restarts: ${report.evidence.restartCount}`} variant="outlined" sx={{ fontSize: '0.74rem' }} />
                  )}
                  {report.evidence.memoryLimit && (
                    <Chip size="small" label={`Memory Limit: ${report.evidence.memoryLimit}`} variant="outlined" sx={{ fontSize: '0.74rem' }} />
                  )}
                  {report.evidence.cpuLimit && (
                    <Chip size="small" label={`CPU Limit: ${report.evidence.cpuLimit}`} variant="outlined" sx={{ fontSize: '0.74rem' }} />
                  )}
                </Box>
                {report.evidence.relevantLogSnippet && (
                  <Paper
                    elevation={0}
                    sx={{
                      mt: 1.25,
                      p: 1.5,
                      borderRadius: 1.5,
                      bgcolor: isDark ? '#060911' : '#f1f5f9',
                      border: `1px solid ${theme.palette.divider}`,
                      fontFamily: MONO_FONT_FAMILY,
                      fontSize: '0.74rem',
                      maxHeight: 160,
                      overflowY: 'auto',
                      whiteSpace: 'pre-wrap',
                      color: isDark ? '#cbd5e1' : '#334155',
                    }}
                  >
                    {report.evidence.relevantLogSnippet}
                  </Paper>
                )}
              </Box>
            )}

            {/* Live Kubernetes Events */}
            {report.eventsSummary && report.eventsSummary.length > 0 && (
              <Box>
                <Typography variant="caption" sx={{ fontWeight: 800, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Recent Cluster Events ({report.eventsSummary.length})
                </Typography>
                <Box
                  sx={{
                    mt: 0.85,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 0.75,
                    maxHeight: 200,
                    overflowY: 'auto',
                  }}
                >
                  {report.eventsSummary.map((ev, idx) => (
                    <Paper
                      key={idx}
                      elevation={0}
                      sx={{
                        p: 1.15,
                        borderRadius: 1.5,
                        border: `1px solid ${theme.palette.divider}`,
                        bgcolor: isDark ? 'rgba(255,255,255,0.02)' : '#f8fafc',
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap', mb: 0.4 }}>
                        <Chip
                          size="small"
                          color={ev.type === 'Warning' ? 'warning' : 'default'}
                          label={ev.reason}
                          sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700 }}
                        />
                        {ev.involvedObject && (
                          <Typography variant="caption" sx={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 700 }}>
                            {ev.involvedObject}
                          </Typography>
                        )}
                        {ev.count && ev.count > 1 && (
                          <Chip size="small" variant="outlined" label={`x${ev.count}`} sx={{ height: 20, fontSize: '0.7rem' }} />
                        )}
                      </Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.45 }}>
                        {ev.message}
                      </Typography>
                    </Paper>
                  ))}
                </Box>
              </Box>
            )}

            {/* Read-Only Inspection Commands */}
            {report.readOnlyCommands && report.readOnlyCommands.length > 0 && (
              <Box>
                <Typography variant="caption" sx={{ fontWeight: 800, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                  Read-Only Verification Commands
                </Typography>
                <Box sx={{ mt: 0.85, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                  {report.readOnlyCommands.map((cmd, idx) => (
                    <Paper
                      key={idx}
                      elevation={0}
                      sx={{
                        px: 1.25,
                        py: 0.65,
                        borderRadius: 1.5,
                        border: `1px solid ${theme.palette.divider}`,
                        bgcolor: isDark ? '#060911' : '#f1f5f9',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1,
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.85, minWidth: 0 }}>
                        <TerminalIcon sx={{ fontSize: 15, color: 'text.secondary', flexShrink: 0 }} />
                        <Typography
                          variant="caption"
                          sx={{
                            fontFamily: MONO_FONT_FAMILY,
                            fontSize: '0.75rem',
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
                        onClick={() => handleCopyText(`cmd-${idx}`, cmd)}
                      >
                        {copiedId === `cmd-${idx}` ? <CheckIcon sx={{ fontSize: 15, color: 'success.main' }} /> : <ContentCopyIcon sx={{ fontSize: 15 }} />}
                      </IconButton>
                    </Paper>
                  ))}
                </Box>
              </Box>
            )}

            {/* Recommended Operator Steps + Advisory Guidance */}
            <Box>
              <Typography variant="caption" sx={{ fontWeight: 800, letterSpacing: 0.6, textTransform: 'uppercase', color: 'text.secondary' }}>
                Advisory Remediation Guidance (Review Only)
              </Typography>
              <Paper
                elevation={0}
                sx={{
                  mt: 0.85,
                  p: 2,
                  borderRadius: 2,
                  border: `1px solid ${theme.palette.divider}`,
                  bgcolor: isDark ? alpha('#3b82f6', 0.05) : alpha('#3b82f6', 0.03),
                }}
              >
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {report.suggestedFix.description}
                </Typography>

                {report.recommendedSteps && report.recommendedSteps.length > 0 && (
                  <Box component="ol" sx={{ m: 0, mt: 1, pl: 2.25, display: 'flex', flexDirection: 'column', gap: 0.4 }}>
                    {report.recommendedSteps.map((step, idx) => (
                      <Typography key={idx} component="li" variant="body2" color="text.secondary" sx={{ fontSize: '0.82rem' }}>
                        {step}
                      </Typography>
                    ))}
                  </Box>
                )}

                {report.suggestedFix.patchYaml && (
                  <Box sx={{ mt: 1.5, position: 'relative' }}>
                    <Paper
                      elevation={0}
                      sx={{
                        p: 1.5,
                        borderRadius: 1.5,
                        bgcolor: isDark ? '#060911' : '#f1f5f9',
                        border: `1px solid ${theme.palette.divider}`,
                        fontFamily: MONO_FONT_FAMILY,
                        fontSize: '0.74rem',
                        overflowX: 'auto',
                        whiteSpace: 'pre',
                        color: isDark ? '#e2e8f0' : '#0f172a',
                      }}
                    >
                      {report.suggestedFix.patchYaml}
                    </Paper>
                    <Tooltip title="Copy Advisory YAML">
                      <IconButton
                        size="small"
                        aria-label="Copy advisory YAML"
                        onClick={() => handleCopyText('yaml', report.suggestedFix.patchYaml!)}
                        sx={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          bgcolor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                        }}
                      >
                        {copiedId === 'yaml' ? <CheckIcon fontSize="small" color="success" /> : <ContentCopyIcon fontSize="small" />}
                      </IconButton>
                    </Tooltip>
                  </Box>
                )}
              </Paper>
            </Box>
          </Box>
        ) : null}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2, borderTop: `1px solid ${theme.palette.divider}`, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <Box sx={{ display: 'flex', gap: 1 }}>
          {resourceType === 'pod' && onOpenLogs && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<ArticleIcon />}
              onClick={() => {
                onClose();
                onOpenLogs(podName, namespace);
              }}
              sx={{ textTransform: 'none', fontWeight: 700 }}
            >
              Inspect Container Logs
            </Button>
          )}
          {report && (
            <Button
              size="small"
              variant="outlined"
              startIcon={copiedId === 'markdown' ? <CheckIcon color="success" /> : <ContentCopyIcon />}
              onClick={handleCopyMarkdownReport}
              sx={{ textTransform: 'none', fontWeight: 700 }}
            >
              {copiedId === 'markdown' ? 'Copied Report' : 'Copy Report (Markdown)'}
            </Button>
          )}
        </Box>

        <Button
          onClick={onClose}
          variant="contained"
          color="primary"
          sx={{ textTransform: 'none', fontWeight: 700 }}
        >
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
