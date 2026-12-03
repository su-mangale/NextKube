'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Tooltip,
  IconButton,
  Divider,
  useTheme,
} from '@mui/material';
import TerminalRoundedIcon from '@mui/icons-material/TerminalRounded';
import ViewInArRoundedIcon from '@mui/icons-material/ViewInArRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import CloudUploadRoundedIcon from '@mui/icons-material/CloudUploadRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import HubRoundedIcon from '@mui/icons-material/HubRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import AltRouteRoundedIcon from '@mui/icons-material/AltRouteRounded';
import CompareArrowsRoundedIcon from '@mui/icons-material/CompareArrowsRounded';
import ShieldRoundedIcon from '@mui/icons-material/ShieldRounded';
import { useShortcuts } from '../utils/shortcuts';
import { EASE_OUT, MONO_FONT_FAMILY } from '../theme/theme';

export interface ExecSessionItem {
  id: string;
  resourceName: string;
  resourceType?: 'pod' | 'node';
  namespace?: string;
  container?: string;
  minimized: boolean;
}

export interface ActionDockProps {
  onToggleConsole: () => void;
  isConsoleOpen: boolean;
  isConsoleConnected?: boolean;
  isConsoleMinimized?: boolean;
  onCreateResource: () => void;
  onOpenCommandPalette?: () => void;
  onToggleTopology?: () => void;
  isTopologyActive?: boolean;
  onTogglePortForward?: () => void;
  activePortForwardsCount?: number;
  onToggleGitOps?: () => void;
  isGitOpsActive?: boolean;
  onToggleSecurityPosture?: () => void;
  onAddCluster?: () => void;
  onSwitchCluster?: () => void;
  onOpenSettings?: () => void;
  onLogout: () => void;
  execSessions?: ExecSessionItem[];
  onToggleSession?: (sessionId: string) => void;
  onCloseSession?: (sessionId: string) => void;
  hasActiveExec?: boolean;
  isExecMinimized?: boolean;
  onToggleExec?: () => void;
  execResourceName?: string;
}

interface RailButtonProps {
  title: string;
  ariaLabel: string;
  onClick?: () => void;
  icon: React.ReactNode;
  active?: boolean;
  connected?: boolean;
  destructive?: boolean;
  badge?: number | string;
}

function DockRailButton({
  title,
  ariaLabel,
  onClick,
  icon,
  active = false,
  connected = false,
  destructive = false,
  badge,
}: RailButtonProps) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  return (
    <Tooltip title={title} placement="left" arrow enterDelay={250}>
      <Box sx={{ position: 'relative' }}>
        <IconButton
          aria-label={ariaLabel}
          onClick={onClick}
          sx={{
            width: 36,
            height: 36,
            borderRadius: 1.75,
            color: active
              ? 'primary.main'
              : connected
                ? 'success.main'
                : destructive
                  ? isDark
                    ? '#f87171'
                    : '#dc2626'
                  : 'text.secondary',
            bgcolor: active
              ? isDark
                ? 'rgba(59, 130, 246, 0.14)'
                : 'rgba(37, 99, 235, 0.1)'
              : connected
                ? isDark
                  ? 'rgba(16, 185, 129, 0.12)'
                  : 'rgba(5, 150, 105, 0.08)'
                : 'transparent',
            border: '1px solid',
            borderColor: active
              ? isDark
                ? 'rgba(59, 130, 246, 0.35)'
                : 'rgba(37, 99, 235, 0.25)'
              : 'transparent',
            transition: `background-color 140ms ${EASE_OUT}, color 140ms ${EASE_OUT}, border-color 140ms ${EASE_OUT}, transform 120ms ${EASE_OUT}`,
            '@media (hover: hover) and (pointer: fine)': {
              '&:hover': {
                bgcolor: destructive
                  ? isDark
                    ? 'rgba(239, 68, 68, 0.12)'
                    : 'rgba(220, 38, 38, 0.08)'
                  : active
                    ? isDark
                      ? 'rgba(59, 130, 246, 0.2)'
                      : 'rgba(37, 99, 235, 0.14)'
                    : isDark
                      ? 'rgba(255, 255, 255, 0.06)'
                      : 'rgba(15, 23, 42, 0.05)',
                color: destructive
                  ? 'error.main'
                  : active
                    ? 'primary.main'
                    : 'text.primary',
              },
            },
            '&:active': {
              transform: 'scale(0.95)',
            },
          }}
        >
          {icon}
        </IconButton>

        {(active || connected) && (
          <Box
            sx={{
              position: 'absolute',
              left: -5,
              top: '50%',
              transform: 'translateY(-50%)',
              width: 3,
              height: active ? 16 : 8,
              borderRadius: 1.5,
              bgcolor: active ? 'primary.main' : 'success.main',
              transition: `height 160ms ${EASE_OUT}, background-color 160ms ${EASE_OUT}`,
            }}
          />
        )}

        {badge !== undefined && badge !== 0 && badge !== '' && (
          <Box
            sx={{
              position: 'absolute',
              top: -2,
              right: -2,
              bgcolor: 'primary.main',
              color: '#ffffff',
              fontSize: '0.6rem',
              fontFamily: MONO_FONT_FAMILY,
              fontVariantNumeric: 'tabular-nums',
              fontWeight: 600,
              borderRadius: '999px',
              minWidth: 15,
              height: 15,
              px: 0.35,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1.5px solid',
              borderColor: 'background.paper',
              pointerEvents: 'none',
            }}
          >
            {badge}
          </Box>
        )}
      </Box>
    </Tooltip>
  );
}

export function ActionDock({
  onToggleConsole,
  isConsoleOpen,
  isConsoleConnected = false,
  isConsoleMinimized = false,
  onCreateResource,
  onOpenCommandPalette,
  onToggleTopology,
  isTopologyActive = false,
  onTogglePortForward,
  activePortForwardsCount = 0,
  onToggleGitOps,
  isGitOpsActive = false,
  onToggleSecurityPosture,
  onAddCluster,
  onSwitchCluster,
  onOpenSettings,
  onLogout,
  execSessions,
  onToggleSession,
  hasActiveExec = false,
  isExecMinimized = false,
  onToggleExec,
  execResourceName,
}: ActionDockProps) {
  const muiTheme = useTheme();
  const isDark = muiTheme.palette.mode === 'dark';
  const { getShortcutKey } = useShortcuts();

  const [isDockVisible, setIsDockVisible] = useState<boolean>(true);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('portlight-dock-visible');
      setIsDockVisible(saved !== 'false');

      const handleVisibilityChange = () => {
        const val = localStorage.getItem('portlight-dock-visible');
        setIsDockVisible(val !== 'false');
      };

      window.addEventListener('portlight-dock-visibility-change', handleVisibilityChange);
      window.addEventListener('storage', handleVisibilityChange);
      return () => {
        window.removeEventListener('portlight-dock-visibility-change', handleVisibilityChange);
        window.removeEventListener('storage', handleVisibilityChange);
      };
    }
  }, []);

  const handleHideDock = () => {
    setIsDockVisible(false);
    if (typeof window !== 'undefined') {
      localStorage.setItem('portlight-dock-visible', 'false');
      window.dispatchEvent(new Event('portlight-dock-visibility-change'));
    }
  };

  const handleShowDock = () => {
    setIsDockVisible(true);
    if (typeof window !== 'undefined') {
      localStorage.setItem('portlight-dock-visible', 'true');
      window.dispatchEvent(new Event('portlight-dock-visibility-change'));
    }
  };

  if (!isDockVisible) {
    return (
      <Tooltip title="Show Quick Rail" placement="left" arrow>
        <Box
          component="button"
          type="button"
          aria-label="Show Quick Rail"
          onClick={handleShowDock}
          sx={{
            position: 'fixed',
            right: 0,
            top: '50%',
            transform: 'translateY(-50%)',
            zIndex: 1350,
            width: 22,
            height: 56,
            p: 0,
            borderTopLeftRadius: 8,
            borderBottomLeftRadius: 8,
            bgcolor: isDark ? '#101319' : '#ffffff',
            border: '1px solid',
            borderColor: 'divider',
            borderRight: 'none',
            boxShadow: isDark ? '0 8px 20px rgba(0, 0, 0, 0.45)' : '0 4px 12px rgba(15, 23, 42, 0.08)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: 'text.secondary',
            transition: `transform 150ms ${EASE_OUT}, color 140ms ${EASE_OUT}`,
            '@media (hover: hover) and (pointer: fine)': {
              '&:hover': {
                transform: 'translateY(-50%) translateX(-2px)',
                color: 'primary.main',
              },
            },
          }}
        >
          <ChevronLeftRoundedIcon sx={{ fontSize: 16 }} />
          {(isConsoleOpen || isConsoleConnected || (execSessions && execSessions.length > 0) || hasActiveExec) && (
            <Box
              sx={{
                width: 4,
                height: 4,
                borderRadius: '50%',
                bgcolor:
                  isConsoleOpen || (execSessions && execSessions.some((s) => !s.minimized)) || hasActiveExec
                    ? 'primary.main'
                    : 'success.main',
                mt: 0.4,
              }}
            />
          )}
        </Box>
      </Tooltip>
    );
  }

  return (
    <Box
      component="aside"
      aria-label="Quick actions"
      sx={{
        position: 'fixed',
        right: { xs: 8, sm: 12 },
        top: '50%',
        transform: 'translateY(-50%)',
        zIndex: 1400,
        pointerEvents: 'auto',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 0.65,
          p: 0.7,
          borderRadius: 3,
          bgcolor: isDark ? 'rgba(17, 21, 30, 0.88)' : 'rgba(255, 255, 255, 0.92)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: '1px solid',
          borderColor: isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(15, 23, 42, 0.1)',
          boxShadow: isDark
            ? 'inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 16px 40px rgba(0, 0, 0, 0.6)'
            : 'inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 10px 28px rgba(15, 23, 42, 0.1)',
        }}
      >
        <DockRailButton
          title={
            isConsoleConnected
              ? isConsoleMinimized
                ? `KubeConsole (minimized) — click to restore (${getShortcutKey('console') || 'Ctrl+\\'})`
                : `KubeConsole (active) — click to minimize (${getShortcutKey('console') || 'Ctrl+\\'})`
              : `KubeConsole Shell (${getShortcutKey('console') || 'Ctrl+\\'})`
          }
          ariaLabel="Toggle KubeConsole"
          onClick={onToggleConsole}
          icon={<TerminalRoundedIcon sx={{ fontSize: 18 }} />}
          active={isConsoleOpen}
          connected={isConsoleConnected && isConsoleMinimized}
        />

        {execSessions && execSessions.length > 0 ? (
          execSessions.map((session, index) => {
            const label = `${session.resourceName}${session.container ? ` [${session.container}]` : ''}`;
            const isMin = session.minimized;
            return (
              <DockRailButton
                key={session.id}
                title={`Pod Exec: ${label} (${isMin ? 'click to restore' : 'click to minimize'})`}
                ariaLabel={`Toggle Pod Exec ${label}`}
                onClick={() => {
                  if (onToggleSession) onToggleSession(session.id);
                  else if (onToggleExec) onToggleExec();
                }}
                icon={<ViewInArRoundedIcon sx={{ fontSize: 18 }} />}
                active={!isMin}
                connected={isMin}
                badge={execSessions.length > 1 ? index + 1 : undefined}
              />
            );
          })
        ) : hasActiveExec ? (
          <DockRailButton
            title={`Pod Exec: ${execResourceName || 'Container Shell'} (${isExecMinimized ? 'click to restore' : 'click to minimize'})`}
            ariaLabel="Toggle Pod Exec"
            onClick={onToggleExec}
            icon={<ViewInArRoundedIcon sx={{ fontSize: 18 }} />}
            active={!isExecMinimized}
            connected={isExecMinimized}
          />
        ) : null}

        {onToggleTopology && (
          <DockRailButton
            title={`Topology Map (${getShortcutKey('topology') || 'Alt+T'})`}
            ariaLabel="Toggle Topology Map"
            onClick={onToggleTopology}
            icon={<HubRoundedIcon sx={{ fontSize: 18 }} />}
            active={isTopologyActive}
          />
        )}

        {onOpenCommandPalette && (
          <DockRailButton
            title={`Command Palette (${getShortcutKey('commandPalette') || 'Ctrl+K'})`}
            ariaLabel="Open Command Palette"
            onClick={onOpenCommandPalette}
            icon={<SearchRoundedIcon sx={{ fontSize: 18 }} />}
          />
        )}

        {onTogglePortForward && (
          <DockRailButton
            title={`Port Forwarding (${getShortcutKey('portForward') || 'Alt+P'}) — ${activePortForwardsCount} active`}
            ariaLabel="Open Port Forwarding"
            onClick={onTogglePortForward}
            icon={<AltRouteRoundedIcon sx={{ fontSize: 18 }} />}
            badge={activePortForwardsCount > 0 ? activePortForwardsCount : undefined}
          />
        )}

        {onToggleGitOps && (
          <DockRailButton
            title={`GitOps (FluxCD) (${getShortcutKey('gitops') || 'Alt+G'})`}
            ariaLabel="Toggle GitOps"
            onClick={onToggleGitOps}
            icon={<CompareArrowsRoundedIcon sx={{ fontSize: 18 }} />}
            active={isGitOpsActive}
          />
        )}

        {onToggleSecurityPosture && (
          <DockRailButton
            title="Security & CIS Audit"
            ariaLabel="Open Security & CIS Audit"
            onClick={onToggleSecurityPosture}
            icon={<ShieldRoundedIcon sx={{ fontSize: 18 }} />}
          />
        )}

        <DockRailButton
          title={`Apply Manifest (${getShortcutKey('create') || 'Alt+A'})`}
          ariaLabel="Apply or Create Kubernetes Manifest"
          onClick={onCreateResource}
          icon={<AddRoundedIcon sx={{ fontSize: 19 }} />}
        />

        {onAddCluster && (
          <DockRailButton
            title={`Attach Cluster (${getShortcutKey('addCluster') || 'Alt+N'})`}
            ariaLabel="Attach Cluster"
            onClick={onAddCluster}
            icon={<CloudUploadRoundedIcon sx={{ fontSize: 18 }} />}
          />
        )}

        {onSwitchCluster && (
          <DockRailButton
            title={`Switch Cluster (${getShortcutKey('switchCluster') || 'Alt+S'})`}
            ariaLabel="Switch Cluster"
            onClick={onSwitchCluster}
            icon={<SwapHorizRoundedIcon sx={{ fontSize: 18 }} />}
          />
        )}

        {onOpenSettings && (
          <DockRailButton
            title={`Settings (${getShortcutKey('settings') || 'Alt+,'})`}
            ariaLabel="Open Settings"
            onClick={onOpenSettings}
            icon={<SettingsRoundedIcon sx={{ fontSize: 18 }} />}
          />
        )}

        <Divider sx={{ width: 20, my: 0.2 }} />

        <DockRailButton
          title="Sign Out"
          ariaLabel="Sign Out of Portlight"
          onClick={onLogout}
          icon={<LogoutRoundedIcon sx={{ fontSize: 17 }} />}
          destructive
        />

        <Tooltip title={`Hide Rail (${getShortcutKey('toggleDock') || 'Alt+D'})`} placement="left" arrow>
          <IconButton
            aria-label="Hide Quick Rail"
            onClick={handleHideDock}
            size="small"
            sx={{
              width: 28,
              height: 24,
              borderRadius: 1.25,
              color: 'text.secondary',
              '@media (hover: hover) and (pointer: fine)': {
                '&:hover': {
                  bgcolor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.05)',
                  color: 'text.primary',
                },
              },
            }}
          >
            <ChevronRightRoundedIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
}
