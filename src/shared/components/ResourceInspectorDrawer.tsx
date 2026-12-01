'use client';

import React, { useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import BlockRoundedIcon from '@mui/icons-material/BlockRounded';
import CheckIcon from '@mui/icons-material/Check';
import CleaningServicesRoundedIcon from '@mui/icons-material/CleaningServicesRounded';
import CloseIcon from '@mui/icons-material/Close';
import CodeIcon from '@mui/icons-material/Code';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import HistoryIcon from '@mui/icons-material/History';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import TerminalIcon from '@mui/icons-material/Terminal';
import TuneIcon from '@mui/icons-material/Tune';
import { MONO_FONT_FAMILY } from '../theme/theme';
import { formatK8sMemory } from '../utils/formatters';
import { StatusBadge, inferStatusTone } from './StatusBadge';

export interface ResourceInspectorDrawerProps {
  resource: any | null;
  resourceKind: string;
  onClose: () => void;
  onOpenLogs?: (resource: any, pluralKind: string) => void;
  onOpenExec?: (resource: any) => void;
  onDiagnose?: (resource: any) => void;
  onViewYaml?: (resource: any) => void;
  onDescribe?: (resource: any) => void;
  onScale?: (resource: any) => void;
  onRestart?: (resource: any) => void;
  onCordon?: (resource: any) => void;
  onDrain?: (resource: any) => void;
}

export function ResourceInspectorDrawer({
  resource,
  resourceKind,
  onClose,
  onOpenLogs,
  onOpenExec,
  onDiagnose,
  onViewYaml,
  onDescribe,
  onScale,
  onRestart,
  onCordon,
  onDrain,
}: ResourceInspectorDrawerProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const [copiedImage, setCopiedImage] = useState(false);

  if (!resource) return null;

  const kindLower = resourceKind.toLowerCase();
  const isPod = kindLower === 'pod';
  const isWorkload = ['deployment', 'statefulset', 'daemonset'].includes(kindLower);
  const isNode = kindLower === 'node';
  const pluralKind = `${kindLower}s`;

  const derivedStatus =
    resource.status ||
    (isWorkload
      ? `${resource.readyReplicas ?? resource.numberReady ?? 0}/${resource.replicas ?? resource.desiredNumberScheduled ?? 0} Ready`
      : 'Active');

  const statusTone = isWorkload
    ? (resource.readyReplicas ?? resource.numberReady ?? 0) >=
      (resource.replicas ?? resource.desiredNumberScheduled ?? 1)
      ? 'success'
      : 'warning'
    : inferStatusTone(String(derivedStatus));

  const handleCopyImage = async () => {
    if (!resource.image) return;
    try {
      await navigator.clipboard.writeText(resource.image);
      setCopiedImage(true);
      setTimeout(() => setCopiedImage(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const telemetryRows: Array<{ label: string; value: string; mono?: boolean }> = [];
  if (resource.namespace) telemetryRows.push({ label: 'Namespace', value: resource.namespace, mono: true });
  if (isPod && resource.ready) telemetryRows.push({ label: 'Containers Ready', value: resource.ready, mono: true });
  if (isWorkload) {
    const ready = resource.readyReplicas ?? resource.numberReady ?? 0;
    const total = resource.replicas ?? resource.desiredNumberScheduled ?? 0;
    telemetryRows.push({ label: 'Replicas', value: `${ready} / ${total}`, mono: true });
    if (resource.updatedReplicas !== undefined) {
      telemetryRows.push({ label: 'Up-to-date', value: String(resource.updatedReplicas), mono: true });
    }
    if (resource.availableReplicas !== undefined) {
      telemetryRows.push({ label: 'Available', value: String(resource.availableReplicas), mono: true });
    }
  }
  if (resource.ip || resource.clusterIp || resource.clusterIP || resource.internalIp) {
    telemetryRows.push({
      label: isNode ? 'Internal IP' : resource.clusterIp || resource.clusterIP ? 'Cluster IP' : 'Pod IP',
      value: resource.ip || resource.clusterIp || resource.clusterIP || resource.internalIp,
      mono: true,
    });
  }
  if (resource.externalIp || resource.externalIP) {
    telemetryRows.push({ label: 'External IP', value: resource.externalIp || resource.externalIP, mono: true });
  }
  if (resource.node) telemetryRows.push({ label: 'Scheduled Node', value: resource.node, mono: true });
  if (resource.cpuUsage || resource.memoryUsage) {
    telemetryRows.push({
      label: 'CPU / Memory',
      value: [resource.cpuUsage, resource.memoryUsage].filter(Boolean).join(' / '),
      mono: true,
    });
  }
  if (isPod && resource.restarts !== undefined) {
    telemetryRows.push({ label: 'Restarts', value: String(resource.restarts), mono: true });
  }
  if (resource.type) telemetryRows.push({ label: 'Service Type', value: resource.type });
  if (resource.ports) {
    const portsStr = Array.isArray(resource.ports)
      ? resource.ports.map((p: any) => (typeof p === 'object' ? `${p.port}/${p.protocol || 'TCP'}` : String(p))).join(', ')
      : String(resource.ports);
    telemetryRows.push({ label: 'Ports', value: portsStr, mono: true });
  }
  if (resource.hosts) telemetryRows.push({ label: 'Hosts', value: String(resource.hosts), mono: true });
  if (resource.ingressClass) telemetryRows.push({ label: 'Ingress Class', value: resource.ingressClass });
  if (isNode) {
    telemetryRows.push({ label: 'Roles', value: resource.roles || 'worker' });
    if (resource.cpuCapacity) telemetryRows.push({ label: 'CPU Capacity', value: String(resource.cpuCapacity), mono: true });
    if (resource.memoryCapacity) {
      telemetryRows.push({ label: 'Memory Capacity', value: formatK8sMemory(resource.memoryCapacity), mono: true });
    }
    if (resource.version) telemetryRows.push({ label: 'Kubelet', value: resource.version, mono: true });
  }
  if (resource.age) telemetryRows.push({ label: 'Age', value: resource.age, mono: true });

  return (
    <Box
      component="aside"
      aria-label={`Inspector for ${resourceKind} ${resource.name}`}
      sx={{
        width: { xs: '100%', md: 360 },
        flexShrink: 0,
        height: '100%',
        borderLeft: '1px solid',
        borderColor: 'divider',
        bgcolor: isDark ? '#0e131e' : '#ffffff',
        color: 'text.primary',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <Box
        sx={{
          px: 2,
          py: 1.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 1.25,
          flexShrink: 0,
        }}
      >
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.85, mb: 0.5 }}>
            <Typography
              variant="caption"
              sx={{
                fontWeight: 700,
                fontSize: '0.7rem',
                color: 'primary.main',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
              }}
            >
              {resourceKind}
            </Typography>
            <StatusBadge label={String(derivedStatus)} tone={statusTone} />
          </Box>
          <Typography
            variant="subtitle1"
            sx={{
              fontWeight: 650,
              fontFamily: MONO_FONT_FAMILY,
              fontSize: '0.86rem',
              lineHeight: 1.35,
              wordBreak: 'break-word',
              color: 'text.primary',
            }}
          >
            {resource.name}
          </Typography>
        </Box>

        <Tooltip title="Close inspector (Esc)">
          <IconButton
            aria-label="Close resource inspector"
            size="small"
            onClick={onClose}
            sx={{
              color: 'text.secondary',
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 1.25,
              p: 0.45,
            }}
          >
            <CloseIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      </Box>

      {/* Scrollable Telemetry Details */}
      <Box sx={{ flex: 1, overflowY: 'auto', p: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Box
          sx={{
            p: 1.5,
            borderRadius: 1.75,
            bgcolor: isDark ? 'rgba(255,255,255,0.02)' : '#f8fafc',
            border: '1px solid',
            borderColor: 'divider',
            display: 'grid',
            gridTemplateColumns: '112px 1fr',
            rowGap: 0.9,
            columnGap: 1,
          }}
        >
          {telemetryRows.map((row) => (
            <React.Fragment key={row.label}>
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.72rem' }}>
                {row.label}
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  fontWeight: 600,
                  fontSize: '0.74rem',
                  fontFamily: row.mono ? MONO_FONT_FAMILY : 'inherit',
                  wordBreak: 'break-word',
                  color: 'text.primary',
                }}
              >
                {row.value}
              </Typography>
            </React.Fragment>
          ))}
        </Box>

        {resource.image && (
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                Container Image
              </Typography>
              <Tooltip title={copiedImage ? 'Copied' : 'Copy full image'}>
                <IconButton
                  aria-label="Copy container image"
                  size="small"
                  onClick={handleCopyImage}
                  sx={{ p: 0.25, color: copiedImage ? 'success.main' : 'text.secondary' }}
                >
                  {copiedImage ? <CheckIcon sx={{ fontSize: 14 }} /> : <ContentCopyIcon sx={{ fontSize: 14 }} />}
                </IconButton>
              </Tooltip>
            </Box>
            <Box
              sx={{
                fontFamily: MONO_FONT_FAMILY,
                fontSize: '0.72rem',
                bgcolor: isDark ? 'rgba(255,255,255,0.04)' : '#f1f5f9',
                border: '1px solid',
                borderColor: 'divider',
                px: 1.1,
                py: 0.85,
                borderRadius: 1.25,
                wordBreak: 'break-all',
              }}
            >
              {resource.image}
            </Box>
          </Box>
        )}

        {Array.isArray(resource.containers) && resource.containers.length > 0 && (
          <Box>
            <Divider sx={{ mb: 1.5 }} />
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontWeight: 600, mb: 0.75 }}>
              Containers ({resource.containers.length})
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.6 }}>
              {resource.containers.map((c: string) => (
                <Chip
                  key={c}
                  size="small"
                  label={c}
                  sx={{
                    height: 22,
                    fontSize: '0.71rem',
                    fontFamily: MONO_FONT_FAMILY,
                    bgcolor: isDark ? 'rgba(255,255,255,0.05)' : '#f1f5f9',
                  }}
                />
              ))}
            </Box>
          </Box>
        )}
      </Box>

      {/* Tailored Action Footer */}
      <Box
        sx={{
          p: 1.75,
          borderTop: '1px solid',
          borderColor: 'divider',
          bgcolor: isDark ? '#0b1019' : '#f8fafc',
          display: 'flex',
          flexDirection: 'column',
          gap: 1,
          flexShrink: 0,
        }}
      >
        {(isPod || isWorkload) && (
          <Box sx={{ display: 'flex', gap: 1 }}>
            {onOpenLogs && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<ReceiptLongIcon sx={{ fontSize: 15 }} />}
                onClick={() => onOpenLogs(resource, pluralKind)}
                fullWidth
              >
                Logs
              </Button>
            )}
            {isPod && onOpenExec && (
              <Button
                variant="contained"
                size="small"
                startIcon={<TerminalIcon sx={{ fontSize: 15 }} />}
                onClick={() => onOpenExec(resource)}
                fullWidth
              >
                Shell Exec
              </Button>
            )}
            {isWorkload && onScale && (kindLower === 'deployment' || kindLower === 'statefulset') && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<TuneIcon sx={{ fontSize: 15 }} />}
                onClick={() => onScale(resource)}
                fullWidth
              >
                Scale
              </Button>
            )}
          </Box>
        )}

        {isPod && onDiagnose && resource.status !== 'Running' && resource.status !== 'Completed' && resource.status !== 'Succeeded' && (
          <Button
            variant="outlined"
            color="warning"
            size="small"
            startIcon={<AutoAwesomeIcon sx={{ fontSize: 15 }} />}
            onClick={() => onDiagnose(resource)}
            fullWidth
          >
            Diagnose Pod
          </Button>
        )}

        {isWorkload && onRestart && (
          <Button
            variant="outlined"
            color="warning"
            size="small"
            startIcon={<HistoryIcon sx={{ fontSize: 15 }} />}
            onClick={() => onRestart(resource)}
            fullWidth
          >
            Rollout & Restart
          </Button>
        )}

        {isNode && (
          <Box sx={{ display: 'flex', gap: 1 }}>
            {onCordon && (
              <Button
                variant="outlined"
                color="warning"
                size="small"
                startIcon={<BlockRoundedIcon sx={{ fontSize: 15 }} />}
                onClick={() => onCordon(resource)}
                fullWidth
              >
                {resource.unschedulable ? 'Uncordon' : 'Cordon'}
              </Button>
            )}
            {onDrain && (
              <Button
                variant="outlined"
                color="error"
                size="small"
                startIcon={<CleaningServicesRoundedIcon sx={{ fontSize: 15 }} />}
                onClick={() => onDrain(resource)}
                fullWidth
              >
                Drain
              </Button>
            )}
          </Box>
        )}

        <Box sx={{ display: 'flex', gap: 1 }}>
          {onDescribe && (
            <Button
              variant="outlined"
              size="small"
              startIcon={<DescriptionOutlinedIcon sx={{ fontSize: 15 }} />}
              onClick={() => onDescribe(resource)}
              fullWidth
            >
              Describe
            </Button>
          )}
          {onViewYaml && (
            <Button
              variant="outlined"
              size="small"
              startIcon={<CodeIcon sx={{ fontSize: 15 }} />}
              onClick={() => onViewYaml(resource)}
              fullWidth
            >
              YAML
            </Button>
          )}
        </Box>
      </Box>
    </Box>
  );
}
