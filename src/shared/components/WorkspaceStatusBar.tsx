'use client';

import React from 'react';
import {
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  Tooltip,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import AltRouteRoundedIcon from '@mui/icons-material/AltRouteRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import CloudUploadRoundedIcon from '@mui/icons-material/CloudUploadRounded';
import CompareArrowsRoundedIcon from '@mui/icons-material/CompareArrowsRounded';
import HubRoundedIcon from '@mui/icons-material/HubRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import ShieldRoundedIcon from '@mui/icons-material/ShieldRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import TerminalRoundedIcon from '@mui/icons-material/TerminalRounded';
import ViewInArRoundedIcon from '@mui/icons-material/ViewInArRounded';
import { EASE_OUT, MONO_FONT_FAMILY } from '../theme/theme';
import type { ExecSessionItem } from './ActionDock';

export interface WorkspaceStatusBarProps {
  clusterName: string;
  namespace: string;
  liveConnected?: boolean;
  healthScore?: number;
  isConsoleOpen: boolean;
  isConsoleConnected?: boolean;
  isConsoleMinimized?: boolean;
  onToggleConsole: () => void;
  onOpenCommandPalette: () => void;
  onToggleTopology: () => void;
  isTopologyActive?: boolean;
  onTogglePortForward: () => void;
  activePortForwardsCount?: number;
  onToggleGitOps: () => void;
  isGitOpsActive?: boolean;
  onToggleSecurityPosture: () => void;
  isSecurityActive?: boolean;
  onCreateResource: () => void;
  onAddCluster: () => void;
  onSwitchCluster: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
  execSessions?: ExecSessionItem[];
  onToggleSession?: (sessionId: string) => void;
  onCloseSession?: (sessionId: string) => void;
}

export function WorkspaceStatusBar({
  clusterName,
  namespace,
  liveConnected = false,
  healthScore,
  isConsoleOpen,
  isConsoleConnected = false,
  isConsoleMinimized = false,
  onToggleConsole,
  onOpenCommandPalette,
  onToggleTopology,
  isTopologyActive = false,
  onTogglePortForward,
  activePortForwardsCount = 0,
  onToggleGitOps,
  isGitOpsActive = false,
  onToggleSecurityPosture,
  isSecurityActive = false,
  onCreateResource,
  onAddCluster,
  onSwitchCluster,
  onOpenSettings,
  onLogout,
  execSessions = [],
  onToggleSession,
  onCloseSession,
}: WorkspaceStatusBarProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const statusBtnSx = (active = false, accent?: string) => ({
    minWidth: 'auto',
    height: 22,
    px: 0.9,
    py: 0,
    borderRadius: 1,
    fontSize: '0.7rem',
    fontWeight: active ? 700 : 500,
    textTransform: 'none',
    gap: 0.5,
    color: active ? (accent || theme.palette.primary.main) : 'text.secondary',
    bgcolor: active ? alpha(accent || theme.palette.primary.main, isDark ? 0.16 : 0.1) : 'transparent',
    transition: `background-color 140ms ${EASE_OUT}, color 140ms ${EASE_OUT}`,
    '&:hover': {
      bgcolor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.06)',
      color: active ? (accent || theme.palette.primary.main) : 'text.primary',
    },
  });

  const healthColor =
    healthScore === undefined
      ? '#10b981'
      : healthScore >= 90
      ? '#10b981'
      : healthScore >= 70
      ? '#f59e0b'
      : '#ef4444';

  return (
    <Box
      component="footer"
      aria-label="Workspace status and quick tools"
      sx={{
        height: 30,
        px: 1.5,
        bgcolor: isDark ? '#0b0e15' : '#f1f5f9',
        borderTop: '1px solid',
        borderColor: 'divider',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1,
        flexShrink: 0,
        zIndex: 20,
        color: 'text.secondary',
        overflowX: 'auto',
        overflowY: 'hidden',
        '&::-webkit-scrollbar': { display: 'none' },
      }}
    >
      {/* Left: Live connection + Cluster/Namespace telemetry */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
        <Tooltip title={liveConnected ? 'Live Kubernetes watch stream connected' : 'Periodic cluster sync active'}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
            <Box
              sx={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                bgcolor: liveConnected ? '#10b981' : '#3b82f6',
                boxShadow: liveConnected ? '0 0 6px rgba(16, 185, 129, 0.7)' : 'none',
              }}
            />
            <Typography
              variant="caption"
              sx={{
                fontFamily: MONO_FONT_FAMILY,
                fontSize: '0.68rem',
                fontWeight: 650,
                color: 'text.primary',
                maxWidth: 165,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {clusterName}
            </Typography>
          </Box>
        </Tooltip>

        <Divider orientation="vertical" flexItem sx={{ height: 14, my: 'auto' }} />

        <Typography
          variant="caption"
          sx={{
            fontFamily: MONO_FONT_FAMILY,
            fontSize: '0.67rem',
            color: 'text.secondary',
            display: { xs: 'none', sm: 'inline' },
          }}
        >
          ns:{namespace === 'all' ? 'all' : namespace}
        </Typography>

        {healthScore !== undefined && (
          <Tooltip title="Cluster health posture">
            <Chip
              size="small"
              onClick={onToggleSecurityPosture}
              label={`Health ${healthScore}%`}
              sx={{
                height: 18,
                fontSize: '0.64rem',
                fontWeight: 700,
                fontFamily: MONO_FONT_FAMILY,
                bgcolor: alpha(healthColor, isDark ? 0.16 : 0.12),
                color: healthColor,
                borderRadius: 0.9,
                cursor: 'pointer',
              }}
            />
          </Tooltip>
        )}
      </Box>

      {/* Center: Docked Workbench Sessions & Quick Studio Modules */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.45, flexShrink: 0 }}>
        <Button
          size="small"
          onClick={onToggleConsole}
          sx={statusBtnSx(isConsoleOpen || isConsoleConnected, '#10b981')}
        >
          <TerminalRoundedIcon sx={{ fontSize: 14 }} aria-hidden="true" />
          <span>KubeConsole</span>
          {isConsoleConnected && (
            <Box
              component="span"
              sx={{
                width: 5,
                height: 5,
                borderRadius: '50%',
                bgcolor: isConsoleMinimized ? '#f59e0b' : '#10b981',
              }}
            />
          )}
        </Button>

        {execSessions.map((sess) => (
          <Box
            key={sess.id}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              height: 22,
              pl: 0.75,
              pr: 0.3,
              borderRadius: 1,
              bgcolor: alpha('#38bdf8', isDark ? 0.14 : 0.1),
              border: `1px solid ${alpha('#38bdf8', 0.3)}`,
              gap: 0.4,
            }}
          >
            <Button
              size="small"
              onClick={() => onToggleSession?.(sess.id)}
              aria-label={`Focus exec shell for ${sess.resourceName}`}
              startIcon={<ViewInArRoundedIcon sx={{ fontSize: 12, color: '#38bdf8' }} aria-hidden="true" />}
              sx={{
                minWidth: 'auto',
                height: 20,
                px: 0.4,
                py: 0,
                textTransform: 'none',
                color: 'text.primary',
                fontFamily: MONO_FONT_FAMILY,
                fontSize: '0.72rem',
                fontWeight: 600,
                '& .MuiButton-startIcon': { mr: 0.5, ml: 0 },
              }}
            >
              <Box component="span" sx={{ maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {sess.resourceName}
              </Box>
            </Button>
            {onCloseSession && (
              <IconButton
                aria-label={`Close exec session ${sess.resourceName}`}
                size="small"
                onClick={() => onCloseSession(sess.id)}
                sx={{ p: 0.15, color: 'text.secondary', '&:hover': { color: 'error.main' } }}
              >
                <CloseRoundedIcon sx={{ fontSize: 12 }} />
              </IconButton>
            )}
          </Box>
        ))}

        <Divider orientation="vertical" flexItem sx={{ height: 14, my: 'auto', mx: 0.35 }} />

        <Button size="small" onClick={onToggleTopology} sx={statusBtnSx(isTopologyActive)}>
          <HubRoundedIcon sx={{ fontSize: 14 }} aria-hidden="true" />
          <span>Topology</span>
        </Button>

        <Button size="small" onClick={onToggleGitOps} sx={statusBtnSx(isGitOpsActive)}>
          <CompareArrowsRoundedIcon sx={{ fontSize: 14 }} aria-hidden="true" />
          <span>GitOps</span>
        </Button>

        <Button size="small" onClick={onTogglePortForward} sx={statusBtnSx(activePortForwardsCount > 0, '#0ea5e9')}>
          <AltRouteRoundedIcon sx={{ fontSize: 14 }} aria-hidden="true" />
          <span>Forwards{activePortForwardsCount > 0 ? ` (${activePortForwardsCount})` : ''}</span>
        </Button>

        <Button size="small" onClick={onToggleSecurityPosture} sx={statusBtnSx(isSecurityActive, '#f59e0b')}>
          <ShieldRoundedIcon sx={{ fontSize: 14 }} aria-hidden="true" />
          <span>Security</span>
        </Button>
      </Box>

      {/* Right: Quick Cluster & Utility Controls */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.35, flexShrink: 0 }}>
        <Tooltip title="Apply YAML Manifest">
          <IconButton aria-label="Apply YAML manifest" size="small" onClick={onCreateResource} sx={{ p: 0.35, color: 'text.secondary' }}>
            <AddRoundedIcon sx={{ fontSize: 15 }} />
          </IconButton>
        </Tooltip>

        <Tooltip title="Connect Cluster">
          <IconButton aria-label="Connect cluster" size="small" onClick={onAddCluster} sx={{ p: 0.35, color: 'text.secondary' }}>
            <CloudUploadRoundedIcon sx={{ fontSize: 14 }} />
          </IconButton>
        </Tooltip>

        <Tooltip title="Switch Cluster">
          <IconButton aria-label="Switch cluster" size="small" onClick={onSwitchCluster} sx={{ p: 0.35, color: 'text.secondary' }}>
            <SwapHorizRoundedIcon sx={{ fontSize: 15 }} />
          </IconButton>
        </Tooltip>

        <Tooltip title="Command Palette (⌘K)">
          <Button size="small" onClick={onOpenCommandPalette} sx={statusBtnSx(false)}>
            <SearchRoundedIcon sx={{ fontSize: 13 }} aria-hidden="true" />
            <Box component="span" sx={{ fontFamily: MONO_FONT_FAMILY, fontSize: '0.65rem' }}>
              ⌘K
            </Box>
          </Button>
        </Tooltip>

        <Tooltip title="Workspace Settings">
          <IconButton aria-label="Workspace settings" size="small" onClick={onOpenSettings} sx={{ p: 0.35, color: 'text.secondary' }}>
            <SettingsRoundedIcon sx={{ fontSize: 14 }} />
          </IconButton>
        </Tooltip>

        <Tooltip title="Sign Out">
          <IconButton
            aria-label="Sign out"
            size="small"
            onClick={onLogout}
            sx={{ p: 0.35, color: 'text.secondary', '&:hover': { color: 'error.main' } }}
          >
            <LogoutRoundedIcon sx={{ fontSize: 14 }} />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
}
