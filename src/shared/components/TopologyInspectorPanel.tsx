'use client';

import React from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  Paper,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import ArticleIcon from '@mui/icons-material/Article';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import CloseIcon from '@mui/icons-material/Close';
import CodeIcon from '@mui/icons-material/Code';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import TerminalIcon from '@mui/icons-material/Terminal';
import TuneIcon from '@mui/icons-material/Tune';
import type { LayoutEdge, LayoutNode } from '../utils/topology-layout';
import {
  getTopologyKindAccent,
  getTopologyKindIcon,
  getTopologyStatusColor,
} from '../utils/topology-meta';
import { MONO_FONT_FAMILY } from '../theme/theme';

export interface TopologyInspectorPanelProps {
  node: LayoutNode;
  edges: LayoutEdge[];
  tracedCount: number;
  onClose: () => void;
  onFocusNode: (nodeId: string) => void;
  onOpenLogs?: (resource: any, kind: string) => void;
  onOpenExec?: (resource: any) => void;
  onViewYaml?: (resource: any) => void;
  onScale?: (resource: any) => void;
  onRestart?: (resource: any) => void;
}

export function TopologyInspectorPanel({
  node,
  edges,
  tracedCount,
  onClose,
  onFocusNode,
  onOpenLogs,
  onOpenExec,
  onViewYaml,
  onScale,
  onRestart,
}: TopologyInspectorPanelProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const statusColor = getTopologyStatusColor(node.status);
  const kindAccent = getTopologyKindAccent(node.kind);

  const upstreamEdges = edges.filter((e) => e.targetNode.id === node.id);
  const downstreamEdges = edges.filter((e) => e.sourceNode.id === node.id);

  // Target object passed to Pod Logs / Exec / Scale / YAML callbacks
  const actionTarget =
    node.id.startsWith('group:') && node.collapsedPods?.length
      ? {
          ...node.collapsedPods[0],
          kind: 'Deployment',
          name: node.collapsedPods[0].name,
        }
      : node;

  const isGroupedPods = node.id.startsWith('group:') && Boolean(node.collapsedPods?.length);
  const canViewLogs =
    !isGroupedPods &&
    (node.kind === 'Pod' || ['Deployment', 'DaemonSet', 'StatefulSet'].includes(node.kind)) &&
    Boolean(onOpenLogs);

  const labelEntries = Object.entries(node.labels || {}).slice(0, 6);

  return (
    <Box
      component="aside"
      aria-label={`Inspector for ${node.kind} ${node.name}`}
      sx={{
        width: { xs: '100%', md: 360 },
        flexShrink: 0,
        height: '100%',
        borderLeft: `1px solid ${theme.palette.divider}`,
        bgcolor: isDark ? '#0e131e' : '#ffffff',
        color: 'text.primary',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        zIndex: 12,
      }}
    >
      {/* Header */}
      <Box
        sx={{
          px: 2,
          py: 1.5,
          borderBottom: `1px solid ${theme.palette.divider}`,
          borderTop: `3px solid ${kindAccent}`,
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 1.25,
        }}
      >
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.5 }}>
            {getTopologyKindIcon(node.kind, 16)}
            <Typography
              variant="caption"
              sx={{
                fontWeight: 750,
                fontSize: '0.68rem',
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: kindAccent,
              }}
            >
              {node.kind}
            </Typography>
            <Chip
              size="small"
              label={node.status}
              sx={{
                height: 18,
                fontSize: '0.64rem',
                fontWeight: 700,
                bgcolor: alpha(statusColor, 0.14),
                color: statusColor,
                ml: 'auto',
              }}
            />
          </Box>
          <Typography
            variant="subtitle1"
            sx={{
              fontWeight: 750,
              fontSize: '0.92rem',
              lineHeight: 1.3,
              wordBreak: 'break-word',
              color: 'text.primary',
            }}
          >
            {node.name}
          </Typography>
        </Box>

        <Tooltip title="Close inspector (Esc)">
          <IconButton
            aria-label="Close inspector"
            size="small"
            onClick={onClose}
            sx={{
              color: 'text.secondary',
              border: `1px solid ${theme.palette.divider}`,
              borderRadius: 1.25,
              p: 0.45,
            }}
          >
            <CloseIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      </Box>

      {/* Scrollable Body */}
      <Box sx={{ flex: 1, overflowY: 'auto', p: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {/* Live Diagnostic Banner (Broken selector / CrashLoop / Unbound PVC / Node condition) */}
        {node.diagnostic && (
          <Alert
            severity={node.status === 'Error' || node.status === 'CrashLoop' || node.status === 'Failed' ? 'error' : 'warning'}
            sx={{ py: 0.6, px: 1.25, borderRadius: 1.5, '& .MuiAlert-message': { fontSize: '0.76rem' } }}
          >
            {node.diagnostic}
          </Alert>
        )}

        {/* Blast Radius & Dependency Trace */}
        <Box
          sx={{
            p: 1.5,
            borderRadius: 1.75,
            bgcolor: isDark ? 'rgba(255,255,255,0.025)' : '#f8fafc',
            border: `1px solid ${theme.palette.divider}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 1.25,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="caption" sx={{ fontWeight: 750, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '0.66rem' }}>
              Dependency Trace
            </Typography>
            <Typography variant="caption" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.68rem', color: 'primary.main', fontWeight: 600 }}>
              {tracedCount} in chain
            </Typography>
          </Box>

          {/* Upstream */}
          <Box>
            <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: 'text.secondary', fontSize: '0.7rem', mb: 0.5 }}>
              <ArrowBackIcon sx={{ fontSize: 13 }} aria-hidden="true" />
              Upstream Callers ({upstreamEdges.length})
            </Typography>
            {upstreamEdges.length === 0 ? (
              <Typography variant="caption" color="text.disabled" sx={{ fontSize: '0.72rem' }}>
                Entry point / no upstream edges in current view
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.6 }}>
                {upstreamEdges.map((edge) => (
                  <Chip
                    key={edge.id}
                    size="small"
                    icon={getTopologyKindIcon(edge.sourceNode.kind, 13)}
                    label={edge.sourceNode.name}
                    onClick={() => onFocusNode(edge.sourceNode.id)}
                    sx={{
                      height: 22,
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      maxWidth: '100%',
                      cursor: 'pointer',
                      bgcolor: isDark ? 'rgba(255,255,255,0.05)' : '#ffffff',
                      border: `1px solid ${theme.palette.divider}`,
                    }}
                  />
                ))}
              </Box>
            )}
          </Box>

          {/* Downstream */}
          <Box>
            <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: 'text.secondary', fontSize: '0.7rem', mb: 0.5 }}>
              <ArrowForwardIcon sx={{ fontSize: 13 }} aria-hidden="true" />
              Downstream Targets ({downstreamEdges.length})
            </Typography>
            {downstreamEdges.length === 0 ? (
              <Typography variant="caption" color="text.disabled" sx={{ fontSize: '0.72rem' }}>
                Leaf resource / no downstream dependencies in current view
              </Typography>
            ) : (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.6 }}>
                {downstreamEdges.map((edge) => (
                  <Chip
                    key={edge.id}
                    size="small"
                    icon={getTopologyKindIcon(edge.targetNode.kind, 13)}
                    label={`${edge.targetNode.name}${edge.label ? ` (${edge.label})` : ''}`}
                    onClick={() => onFocusNode(edge.targetNode.id)}
                    sx={{
                      height: 22,
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      maxWidth: '100%',
                      cursor: 'pointer',
                      bgcolor: isDark ? 'rgba(255,255,255,0.05)' : '#ffffff',
                      border: `1px solid ${theme.palette.divider}`,
                    }}
                  />
                ))}
              </Box>
            )}
          </Box>
        </Box>

        {/* Telemetry Metadata */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography variant="caption" sx={{ fontWeight: 750, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '0.66rem' }}>
            Runtime Telemetry
          </Typography>

          <Box sx={{ display: 'grid', gridTemplateColumns: '100px 1fr', rowGap: 0.9, columnGap: 1, fontSize: '0.75rem' }}>
            <Typography variant="caption" color="text.secondary">Namespace</Typography>
            <Typography variant="caption" sx={{ fontWeight: 650, fontFamily: MONO_FONT_FAMILY }}>
              {node.namespace || 'Cluster-Scoped'}
            </Typography>

            {node.detail && (
              <>
                <Typography variant="caption" color="text.secondary">Summary</Typography>
                <Typography variant="caption" sx={{ fontWeight: 600 }}>{node.detail}</Typography>
              </>
            )}

            {node.ip && (
              <>
                <Typography variant="caption" color="text.secondary">IP / Endpoint</Typography>
                <Typography variant="caption" sx={{ fontWeight: 600, fontFamily: MONO_FONT_FAMILY }}>
                  {node.ip}
                </Typography>
              </>
            )}

            {node.ports && (
              <>
                <Typography variant="caption" color="text.secondary">Ports</Typography>
                <Typography variant="caption" sx={{ fontWeight: 600, fontFamily: MONO_FONT_FAMILY }}>
                  {node.ports}
                </Typography>
              </>
            )}

            {node.nodeName && (
              <>
                <Typography variant="caption" color="text.secondary">Node</Typography>
                <Typography
                  variant="caption"
                  onClick={() => onFocusNode(`node:${node.nodeName}`)}
                  sx={{ fontWeight: 650, fontFamily: MONO_FONT_FAMILY, color: 'primary.main', cursor: 'pointer', '&:hover': { textDecoration: 'underline' } }}
                >
                  {node.nodeName}
                </Typography>
              </>
            )}

            {node.age && (
              <>
                <Typography variant="caption" color="text.secondary">Age</Typography>
                <Typography variant="caption" sx={{ fontWeight: 600, fontFamily: MONO_FONT_FAMILY }}>
                  {node.age}
                </Typography>
              </>
            )}
          </Box>

          {node.image && (
            <Box sx={{ mt: 0.5 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.4 }}>
                Container Image
              </Typography>
              <Box
                sx={{
                  fontFamily: MONO_FONT_FAMILY,
                  fontSize: '0.7rem',
                  bgcolor: isDark ? 'rgba(255,255,255,0.04)' : '#f1f5f9',
                  border: `1px solid ${theme.palette.divider}`,
                  px: 1,
                  py: 0.75,
                  borderRadius: 1.25,
                  wordBreak: 'break-all',
                }}
              >
                {node.image}
              </Box>
            </Box>
          )}

          {labelEntries.length > 0 && (
            <Box sx={{ mt: 0.5 }}>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                Labels
              </Typography>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                {labelEntries.map(([k, v]) => (
                  <Chip
                    key={k}
                    size="small"
                    label={`${k}=${v}`}
                    sx={{
                      height: 20,
                      fontSize: '0.65rem',
                      fontFamily: MONO_FONT_FAMILY,
                      bgcolor: isDark ? 'rgba(255,255,255,0.04)' : '#f1f5f9',
                    }}
                  />
                ))}
              </Box>
            </Box>
          )}
        </Box>

        {/* Replica Pods Quick-Inspect List */}
        {node.collapsedPods && node.collapsedPods.length > 0 && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
            <Divider />
            <Typography variant="caption" sx={{ fontWeight: 750, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.05em', fontSize: '0.66rem', mt: 0.5 }}>
              Replica Pods ({node.collapsedPods.length})
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.6, maxHeight: 240, overflowY: 'auto' }}>
              {node.collapsedPods.map((cp) => {
                const cpColor = getTopologyStatusColor(cp.status);
                return (
                  <Paper
                    key={cp.id}
                    variant="outlined"
                    sx={{
                      px: 1,
                      py: 0.75,
                      borderRadius: 1.25,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 0.75,
                      bgcolor: isDark ? 'rgba(255,255,255,0.02)' : '#ffffff',
                    }}
                  >
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography variant="caption" sx={{ fontWeight: 650, fontFamily: MONO_FONT_FAMILY, fontSize: '0.7rem', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {cp.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                        {cp.detail}{cp.nodeName ? ` · ${cp.nodeName}` : ''}
                      </Typography>
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.4, flexShrink: 0 }}>
                      <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: cpColor }} title={cp.status} />
                      {onOpenLogs && (
                        <Tooltip title="Pod Logs">
                          <IconButton
                            aria-label={`View logs for pod ${cp.name}`}
                            size="small"
                            onClick={() => onOpenLogs(cp, 'pods')}
                            sx={{ p: 0.35 }}
                          >
                            <ArticleIcon sx={{ fontSize: 15 }} />
                          </IconButton>
                        </Tooltip>
                      )}
                      {onOpenExec && (
                        <Tooltip title="Pod Shell">
                          <IconButton
                            aria-label={`Open shell in pod ${cp.name}`}
                            size="small"
                            onClick={() => onOpenExec(cp)}
                            sx={{ p: 0.35 }}
                          >
                            <TerminalIcon sx={{ fontSize: 15 }} />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Box>
                  </Paper>
                );
              })}
            </Box>
          </Box>
        )}
      </Box>

      {/* Action Footer */}
      <Box
        sx={{
          p: 1.75,
          borderTop: `1px solid ${theme.palette.divider}`,
          bgcolor: isDark ? '#0b1019' : '#f8fafc',
          display: 'flex',
          flexDirection: 'column',
          gap: 1,
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: 'flex', gap: 1 }}>
          {canViewLogs && (
            <Button
              variant="outlined"
              size="small"
              startIcon={<ArticleIcon sx={{ fontSize: 15 }} />}
              onClick={() => onOpenLogs?.(actionTarget, `${node.kind.toLowerCase()}s`)}
              fullWidth
              sx={{ textTransform: 'none', fontWeight: 650 }}
            >
              Logs
            </Button>
          )}

          {node.kind === 'Pod' && !isGroupedPods && onOpenExec && (
            <Button
              variant="contained"
              size="small"
              startIcon={<TerminalIcon sx={{ fontSize: 15 }} />}
              onClick={() => onOpenExec(actionTarget)}
              fullWidth
              sx={{ textTransform: 'none', fontWeight: 650 }}
            >
              Shell Exec
            </Button>
          )}
        </Box>

        {!isGroupedPods && onViewYaml && (
          <Button
            variant="outlined"
            size="small"
            startIcon={<CodeIcon sx={{ fontSize: 15 }} />}
            onClick={() => onViewYaml(node)}
            fullWidth
            sx={{ textTransform: 'none', fontWeight: 650 }}
          >
            Inspect YAML
          </Button>
        )}

        {['Deployment', 'StatefulSet'].includes(node.kind) && (
          <Box sx={{ display: 'flex', gap: 1 }}>
            {onScale && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<TuneIcon sx={{ fontSize: 15 }} />}
                onClick={() => onScale(node)}
                fullWidth
                sx={{ textTransform: 'none', fontWeight: 650 }}
              >
                Scale
              </Button>
            )}
            {onRestart && (
              <Button
                variant="outlined"
                color="warning"
                size="small"
                startIcon={<RestartAltIcon sx={{ fontSize: 15 }} />}
                onClick={() => onRestart(node)}
                fullWidth
                sx={{ textTransform: 'none', fontWeight: 650 }}
              >
                Rollout
              </Button>
            )}
          </Box>
        )}
      </Box>
    </Box>
  );
}
