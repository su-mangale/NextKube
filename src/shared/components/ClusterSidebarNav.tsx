'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Typography,
  Collapse,
  Tooltip,
  IconButton,
  InputBase,
  useTheme,
} from '@mui/material';
import ViewSidebarRoundedIcon from '@mui/icons-material/ViewSidebarRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
import HubRoundedIcon from '@mui/icons-material/HubRounded';
import RocketLaunchRoundedIcon from '@mui/icons-material/RocketLaunchRounded';
import LayersRoundedIcon from '@mui/icons-material/LayersRounded';
import StorageRoundedIcon from '@mui/icons-material/StorageRounded';
import DnsRoundedIcon from '@mui/icons-material/DnsRounded';
import FileCopyRoundedIcon from '@mui/icons-material/FileCopyRounded';
import ScheduleRoundedIcon from '@mui/icons-material/ScheduleRounded';
import LanRoundedIcon from '@mui/icons-material/LanRounded';
import LanguageRoundedIcon from '@mui/icons-material/LanguageRounded';
import AltRouteRoundedIcon from '@mui/icons-material/AltRouteRounded';
import SecurityRoundedIcon from '@mui/icons-material/SecurityRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import KeyRoundedIcon from '@mui/icons-material/KeyRounded';
import SdCardRoundedIcon from '@mui/icons-material/SdCardRounded';
import FolderRoundedIcon from '@mui/icons-material/FolderRounded';
import ComputerRoundedIcon from '@mui/icons-material/ComputerRounded';
import PeopleRoundedIcon from '@mui/icons-material/PeopleRounded';
import VpnKeyRoundedIcon from '@mui/icons-material/VpnKeyRounded';
import LockPersonRoundedIcon from '@mui/icons-material/LockPersonRounded';
import SpeedRoundedIcon from '@mui/icons-material/SpeedRounded';
import ExtensionRoundedIcon from '@mui/icons-material/ExtensionRounded';
import NotificationsRoundedIcon from '@mui/icons-material/NotificationsRounded';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import TerminalRoundedIcon from '@mui/icons-material/TerminalRounded';
import CompareArrowsRoundedIcon from '@mui/icons-material/CompareArrowsRounded';
import GitHubIcon from '@mui/icons-material/GitHub';
import { MONO_FONT_FAMILY, EASE_OUT } from '../theme/theme';
import CloudQueueRoundedIcon from '@mui/icons-material/CloudQueueRounded';
import FolderZipRoundedIcon from '@mui/icons-material/FolderZipRounded';
import StoreRoundedIcon from '@mui/icons-material/StoreRounded';
import AutoAwesomeMotionRoundedIcon from '@mui/icons-material/AutoAwesomeMotionRounded';
import WidgetsRoundedIcon from '@mui/icons-material/WidgetsRounded';
import PublishedWithChangesRoundedIcon from '@mui/icons-material/PublishedWithChangesRounded';

export interface ClusterSidebarNavProps {
  activeTab: number;
  onSelectTab: (tabIndex: number) => void;
  onOpenSettings: () => void;
  onOpenCommandPalette?: () => void;
  onOpenPortForward?: () => void;
  onOpenDiff?: () => void;
  onOpenSecurityPosture?: () => void;
  resourceCounts?: Partial<Record<number, number>>;
  shortcutSettingsKey?: string;
  activePortForwardsCount?: number;
}

interface NavItemDef {
  tabIndex: number;
  label: string;
  icon: React.ReactElement;
  badge?: string;
  onClick?: () => void;
}

interface NavGroupDef {
  id: 'workloads' | 'networking' | 'storage' | 'cluster' | 'gitops';
  label: string;
  accentColor: string;
  items: NavItemDef[];
}

export function ClusterSidebarNav({
  activeTab,
  onSelectTab,
  onOpenSettings,
  onOpenCommandPalette: _onOpenCommandPalette,
  onOpenPortForward: _onOpenPortForward,
  onOpenConfigDrift: _onOpenConfigDrift,
  onOpenDiff: _onOpenDiff,
  onOpenSecurityPosture,
  resourceCounts = {},
  shortcutSettingsKey = 'Alt+,',
  activePortForwardsCount = 0,
}: ClusterSidebarNavProps & { onOpenConfigDrift?: () => void }) {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const [collapsed, setCollapsed] = useState(false);
  const [navFilter, setNavFilter] = useState('');

  // State for collapsible groups with localStorage persistence
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    workloads: true,
    networking: true,
    storage: false,
    cluster: false,
    gitops: true,
  });

  // Load saved group collapse state & rail collapse state
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('portlight-sidebar-groups');
        if (saved) {
          const parsed = JSON.parse(saved);
          setExpandedGroups((prev) => ({ ...prev, ...parsed }));
        }
        const savedCollapsed = localStorage.getItem('portlight-sidebar-collapsed');
        if (savedCollapsed === 'true') {
          setCollapsed(true);
        }
      } catch {
        // Fall back to default state
      }
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('portlight-sidebar-collapsed', String(next));
        } catch {
          // ignore storage error
        }
      }
      return next;
    });
  };

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('portlight-sidebar-groups', JSON.stringify(next));
        } catch {
          // ignore storage error
        }
      }
      return next;
    });
  };

  // Auto-expand group if active tab belongs to a collapsed group
  useEffect(() => {
    setExpandedGroups((prev) => {
      let changed = false;
      const next = { ...prev };
      if ([1, 2, 3, 4, 5, 6, 7].includes(activeTab) && !next.workloads) {
        next.workloads = true;
        changed = true;
      }
      if ([8, 9, 10, 23, 28].includes(activeTab) && !next.networking) {
        next.networking = true;
        changed = true;
      }
      if ([11, 12, 13, 14, 22].includes(activeTab) && !next.storage) {
        next.storage = true;
        changed = true;
      }
      if ([15, 16, 17, 18, 19, 20, 21].includes(activeTab) && !next.cluster) {
        next.cluster = true;
        changed = true;
      }
      if ([30, 33, 34, 35, 36, 37, 38, 39].includes(activeTab) && !next.gitops) {
        next.gitops = true;
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [activeTab]);

  // Group definitions matching exact numerical tab indices with signature accent colors
  const groups: NavGroupDef[] = useMemo(
    () => [
      {
        id: 'workloads',
        label: 'Workloads',
        accentColor: '#0ea5e9',
        items: [
          { tabIndex: 2, label: 'Deployments', icon: <LayersRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 1, label: 'Pods', icon: <RocketLaunchRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 4, label: 'StatefulSets', icon: <StorageRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 3, label: 'DaemonSets', icon: <DnsRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 5, label: 'ReplicaSets', icon: <FileCopyRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 6, label: 'Jobs', icon: <TerminalRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 7, label: 'CronJobs', icon: <ScheduleRoundedIcon sx={{ fontSize: 16 }} /> },
        ],
      },
      {
        id: 'networking',
        label: 'Networking',
        accentColor: '#10b981',
        items: [
          { tabIndex: 8, label: 'Services', icon: <LanRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 9, label: 'Ingresses', icon: <LanguageRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 23, label: 'Gateway API', icon: <AltRouteRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 10, label: 'Network Policies', icon: <SecurityRoundedIcon sx={{ fontSize: 16 }} /> },
          {
            tabIndex: 28,
            label: 'Port Forwarding',
            icon: <AltRouteRoundedIcon sx={{ fontSize: 16 }} />,
            badge: activePortForwardsCount > 0 ? `${activePortForwardsCount} active` : undefined,
          },
        ],
      },
      {
        id: 'storage',
        label: 'Config & Storage',
        accentColor: '#f59e0b',
        items: [
          { tabIndex: 11, label: 'ConfigMaps', icon: <DescriptionRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 12, label: 'Secrets', icon: <KeyRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 13, label: 'PVCs', icon: <SdCardRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 22, label: 'Persistent Volumes', icon: <StorageRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 14, label: 'Storage Classes', icon: <FolderRoundedIcon sx={{ fontSize: 16 }} /> },
        ],
      },
      {
        id: 'cluster',
        label: 'Cluster & Access',
        accentColor: '#8b5cf6',
        items: [
          { tabIndex: 15, label: 'Nodes', icon: <ComputerRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 16, label: 'Service Accounts', icon: <PeopleRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 17, label: 'Roles', icon: <VpnKeyRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 18, label: 'Role Bindings', icon: <LockPersonRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 21, label: 'Autoscalers (HPA)', icon: <SpeedRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 19, label: 'Custom Resources', icon: <ExtensionRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 20, label: 'Events', icon: <NotificationsRoundedIcon sx={{ fontSize: 16 }} /> },
        ],
      },
      {
        id: 'gitops',
        label: 'GitOps (FluxCD)',
        accentColor: '#ec4899',
        items: [
          { tabIndex: 30, label: 'GitOps Overview', icon: <CompareArrowsRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 33, label: 'Git Sources (SOT)', icon: <GitHubIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 34, label: 'OCI Repositories', icon: <CloudQueueRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 35, label: 'Buckets (S3)', icon: <FolderZipRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 36, label: 'Helm Repositories', icon: <StoreRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 37, label: 'Kustomizations', icon: <AutoAwesomeMotionRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 38, label: 'Helm Releases (HR)', icon: <WidgetsRoundedIcon sx={{ fontSize: 16 }} /> },
          { tabIndex: 39, label: 'Image Automations', icon: <PublishedWithChangesRoundedIcon sx={{ fontSize: 16 }} /> },
        ],
      },
    ],
    [activePortForwardsCount]
  );

  const filteredGroups = useMemo(() => {
    const q = navFilter.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => item.label.toLowerCase().includes(q)),
      }))
      .filter((group) => group.items.length > 0);
  }, [groups, navFilter]);

  const renderNavItem = (item: NavItemDef, isChild = false, customAccent?: string) => {
    const isSelected = activeTab === item.tabIndex;
    const accent = customAccent || (isDark ? '#60a5fa' : '#2563eb');
    const liveCount = !item.badge ? resourceCounts[item.tabIndex] : undefined;

    const handleClick = () => {
      if (item.onClick) {
        item.onClick();
      } else {
        onSelectTab(item.tabIndex);
      }
    };

    const navButton = (
      <Box
        key={item.tabIndex}
        onClick={handleClick}
        role="button"
        tabIndex={0}
        aria-label={collapsed ? item.label : undefined}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleClick();
          }
        }}
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
          px: collapsed ? 0.75 : 1.25,
          py: 0.62,
          mx: collapsed ? 0.75 : isChild ? 0.5 : 1,
          my: 0.15,
          borderRadius: 1.75,
          cursor: 'pointer',
          position: 'relative',
          transition: `background-color 120ms ${EASE_OUT}, border-color 120ms ${EASE_OUT}, color 120ms ${EASE_OUT}`,
          bgcolor: isSelected
            ? customAccent
              ? isDark
                ? 'rgba(239, 68, 68, 0.14)'
                : 'rgba(220, 38, 38, 0.08)'
              : isDark
                ? 'rgba(59, 130, 246, 0.14)'
                : 'rgba(37, 99, 235, 0.09)'
            : 'transparent',
          border: '1px solid',
          borderColor: isSelected
            ? customAccent
              ? isDark
                ? 'rgba(239, 68, 68, 0.28)'
                : 'rgba(220, 38, 38, 0.2)'
              : isDark
                ? 'rgba(59, 130, 246, 0.28)'
                : 'rgba(37, 99, 235, 0.2)'
            : 'transparent',
          boxShadow: isSelected && isDark ? 'inset 0 1px 0 rgba(255, 255, 255, 0.05)' : 'none',
          color: isSelected
            ? isDark
              ? '#eef1f6'
              : '#0f172a'
            : isDark
              ? 'rgba(238, 241, 246, 0.72)'
              : '#475569',
          '@media (hover: hover) and (pointer: fine)': {
            '&:hover': {
              bgcolor: isSelected
                ? customAccent
                  ? isDark
                    ? 'rgba(239, 68, 68, 0.18)'
                    : 'rgba(220, 38, 38, 0.12)'
                  : isDark
                    ? 'rgba(59, 130, 246, 0.18)'
                    : 'rgba(37, 99, 235, 0.13)'
                : isDark
                  ? 'rgba(255, 255, 255, 0.045)'
                  : 'rgba(15, 23, 42, 0.045)',
              color: isDark ? '#eef1f6' : '#0f172a',
            },
          },
        }}
      >
        {isSelected && (
          <Box
            sx={{
              position: 'absolute',
              left: 0,
              top: '20%',
              bottom: '20%',
              width: 3,
              borderRadius: '0 3px 3px 0',
              bgcolor: accent,
            }}
          />
        )}

        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'flex-start',
            gap: collapsed ? 0 : 1.15,
            minWidth: 0,
            flexGrow: collapsed ? 0 : 1,
          }}
        >
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              color: isSelected ? accent : isDark ? '#8e98ab' : '#64748b',
              transition: `color 120ms ${EASE_OUT}`,
            }}
          >
            {item.icon}
          </Box>
          {!collapsed && (
            <Typography
              variant="body2"
              sx={{
                fontSize: '0.8125rem',
                fontWeight: isSelected ? 600 : 450,
                letterSpacing: '-0.01em',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {item.label}
            </Typography>
          )}
        </Box>

        {!collapsed && item.badge && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.5,
              px: 0.65,
              py: 0.15,
              borderRadius: 1,
              bgcolor: isDark ? 'rgba(16, 185, 129, 0.14)' : 'rgba(5, 150, 105, 0.1)',
              border: `1px solid ${isDark ? 'rgba(16, 185, 129, 0.28)' : 'rgba(5, 150, 105, 0.22)'}`,
            }}
          >
            <Box
              sx={{
                width: 5,
                height: 5,
                borderRadius: '50%',
                bgcolor: 'success.main',
              }}
            />
            <Typography
              sx={{
                fontSize: '0.7rem',
                fontWeight: 600,
                color: isDark ? '#34d399' : '#047857',
                fontFamily: MONO_FONT_FAMILY,
                fontVariantNumeric: 'tabular-nums',
                lineHeight: 1.1,
              }}
            >
              {item.badge}
            </Typography>
          </Box>
        )}

        {!collapsed && typeof liveCount === 'number' && liveCount > 0 && (
          <Typography
            component="span"
            sx={{
              px: 0.65,
              py: 0.1,
              borderRadius: 1,
              fontSize: '0.7rem',
              fontWeight: 600,
              fontFamily: MONO_FONT_FAMILY,
              fontVariantNumeric: 'tabular-nums',
              lineHeight: 1.25,
              bgcolor: isSelected
                ? isDark
                  ? 'rgba(96, 165, 250, 0.2)'
                  : 'rgba(37, 99, 235, 0.14)'
                : isDark
                  ? 'rgba(255, 255, 255, 0.06)'
                  : 'rgba(15, 23, 42, 0.06)',
              color: isSelected
                ? isDark
                  ? '#93c5fd'
                  : '#1d4ed8'
                : isDark
                  ? '#94a3b8'
                  : '#475569',
            }}
          >
            {liveCount > 999 ? '999+' : liveCount}
          </Typography>
        )}
      </Box>
    );

    if (collapsed) {
      const tooltipLabel =
        typeof liveCount === 'number' && liveCount > 0
          ? `${item.label} (${liveCount})`
          : item.badge
            ? `${item.label} (${item.badge})`
            : item.label;
      return (
        <Tooltip key={item.tabIndex} title={tooltipLabel} placement="right" arrow>
          {navButton}
        </Tooltip>
      );
    }

    return navButton;
  };

  return (
    <Box
      component="nav"
      aria-label="Cluster navigation"
      sx={{
        width: collapsed ? 64 : 246,
        minWidth: collapsed ? 64 : 246,
        maxWidth: collapsed ? 64 : 246,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        borderRight: `1px solid ${isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)'}`,
        bgcolor: isDark ? '#0d1017' : '#f9fafc',
        overflow: 'hidden',
        userSelect: 'none',
        transition: 'width 200ms cubic-bezier(0.32, 0.72, 0, 1), min-width 200ms cubic-bezier(0.32, 0.72, 0, 1), max-width 200ms cubic-bezier(0.32, 0.72, 0, 1)',
      }}
    >
      {/* Sidebar Header: Quick Filter + Collapse Rail Toggle */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
          gap: 0.75,
          px: collapsed ? 0.75 : 1.25,
          pt: 1,
          pb: 0.5,
        }}
      >
        {!collapsed && (
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 0.6,
              flexGrow: 1,
              minWidth: 0,
              px: 1,
              py: 0.35,
              borderRadius: 1.5,
              bgcolor: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(15, 23, 42, 0.04)',
              border: `1px solid ${isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.09)'}`,
              transition: `border-color 140ms ${EASE_OUT}, background-color 140ms ${EASE_OUT}`,
              '&:focus-within': {
                borderColor: isDark ? 'rgba(96, 165, 250, 0.45)' : 'rgba(37, 99, 235, 0.45)',
                bgcolor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#ffffff',
              },
            }}
          >
            <SearchRoundedIcon sx={{ fontSize: 15, color: isDark ? '#64748b' : '#94a3b8', flexShrink: 0 }} />
            <InputBase
              value={navFilter}
              onChange={(e) => setNavFilter(e.target.value)}
              placeholder="Filter nav..."
              inputProps={{ 'aria-label': 'Filter navigation resources' }}
              sx={{
                fontSize: '0.78rem',
                color: isDark ? '#e2e8f0' : '#0f172a',
                width: '100%',
                '& input': { p: 0 },
              }}
            />
            {navFilter && (
              <IconButton
                size="small"
                onClick={() => setNavFilter('')}
                aria-label="Clear navigation filter"
                sx={{ p: 0.2, color: isDark ? '#94a3b8' : '#64748b' }}
              >
                <CloseRoundedIcon sx={{ fontSize: 14 }} />
              </IconButton>
            )}
          </Box>
        )}

        <Tooltip title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} placement="right" arrow>
          <IconButton
            size="small"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand navigation sidebar' : 'Collapse navigation sidebar'}
            sx={{
              width: 28,
              height: 28,
              borderRadius: 1.5,
              border: `1px solid ${isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.09)'}`,
              bgcolor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#ffffff',
              color: isDark ? '#94a3b8' : '#475569',
              '&:hover': {
                bgcolor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.05)',
                color: isDark ? '#eef1f6' : '#0f172a',
              },
            }}
          >
            <ViewSidebarRoundedIcon
              sx={{
                fontSize: 15,
                transform: collapsed ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: `transform 180ms ${EASE_OUT}`,
              }}
            />
          </IconButton>
        </Tooltip>
      </Box>

      {/* Scrollable Navigation Items */}
      <Box
        sx={{
          flexGrow: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          py: 0.5,
          scrollbarWidth: 'thin',
          scrollbarColor: isDark ? 'rgba(142, 152, 171, 0.2) transparent' : 'rgba(100, 116, 139, 0.2) transparent',
        }}
      >
        {/* Top Platform Level Section */}
        <Box sx={{ px: collapsed ? 0 : 0.5, pt: 0.25, pb: 0.25 }}>
          {renderNavItem({
            tabIndex: 0,
            label: 'Overview',
            icon: <DashboardRoundedIcon sx={{ fontSize: 17 }} />,
          })}
          {renderNavItem({
            tabIndex: 26,
            label: 'Topology Map',
            icon: <HubRoundedIcon sx={{ fontSize: 17 }} />,
          })}
        </Box>

        <Box
          sx={{
            my: 1,
            mx: collapsed ? 1.25 : 1.5,
            height: '1px',
            bgcolor: isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(15, 23, 42, 0.07)',
          }}
        />

        {/* Categorized Collapsible Resource Groups */}
        {filteredGroups.map((group) => {
          const isExpanded = Boolean(navFilter.trim()) || Boolean(expandedGroups[group.id]);

          if (collapsed) {
            return (
              <Box key={group.id} sx={{ mb: 0.75 }}>
                {group.items.map((item) => renderNavItem(item, true))}
              </Box>
            );
          }

          return (
            <Box key={group.id} sx={{ mb: 0.5 }}>
              <Box
                onClick={() => toggleGroup(group.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleGroup(group.id);
                  }
                }}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  px: 1.5,
                  py: 0.5,
                  mx: 1,
                  borderRadius: 1.5,
                  cursor: 'pointer',
                  transition: `background-color 120ms ${EASE_OUT}`,
                  '@media (hover: hover) and (pointer: fine)': {
                    '&:hover': {
                      bgcolor: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(15, 23, 42, 0.04)',
                    },
                  },
                }}
              >
                <Typography
                  sx={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    letterSpacing: '0.01em',
                    color: isDark
                      ? isExpanded ? '#cbd5e1' : '#6b7280'
                      : isExpanded ? '#334155' : '#64748b',
                    transition: `color 120ms ${EASE_OUT}`,
                  }}
                >
                  {group.label}
                </Typography>

                <ChevronRightRoundedIcon
                  sx={{
                    fontSize: 16,
                    color: isDark ? 'rgba(142, 152, 171, 0.6)' : 'rgba(100, 116, 139, 0.6)',
                    transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                    transition: `transform 160ms ${EASE_OUT}, color 120ms ${EASE_OUT}`,
                  }}
                />
              </Box>

              <Collapse in={isExpanded} timeout={150} unmountOnExit={false}>
                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    ml: 2,
                    pl: 0.5,
                    my: 0.25,
                    borderLeft: `1px solid ${isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.09)'}`,
                  }}
                >
                  {group.items.map((item) => renderNavItem(item, true))}
                </Box>
              </Collapse>
            </Box>
          );
        })}

        <Box
          sx={{
            my: 1,
            mx: collapsed ? 1.25 : 1.5,
            height: '1px',
            bgcolor: isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(15, 23, 42, 0.07)',
          }}
        />

        {/* Platform & Tools Section */}
        <Box sx={{ mb: 0.5, px: collapsed ? 0 : 0.5 }}>
          {!collapsed && (
            <Box sx={{ px: 1.5, py: 0.4, mb: 0.15 }}>
              <Typography
                sx={{
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  letterSpacing: '0.01em',
                  color: isDark ? '#6b7280' : '#64748b',
                }}
              >
                Platform & Tools
              </Typography>
            </Box>
          )}

          {renderNavItem({
            tabIndex: 25,
            label: 'Helm App Store',
            icon: <StorefrontRoundedIcon sx={{ fontSize: 17 }} />,
          })}
          {renderNavItem({
            tabIndex: 24,
            label: 'Audit Trail',
            icon: <HistoryRoundedIcon sx={{ fontSize: 17 }} />,
          })}
          {renderNavItem(
            {
              tabIndex: 32,
              label: 'Security & CIS Audit',
              icon: <SecurityRoundedIcon sx={{ fontSize: 17 }} />,
              onClick: onOpenSecurityPosture ? onOpenSecurityPosture : () => onSelectTab(32),
            },
            false,
            '#ef4444'
          )}
        </Box>
      </Box>

      {/* Pinned Bottom Footer: Settings */}
      <Box
        sx={{
          p: collapsed ? 0.75 : 1.15,
          borderTop: `1px solid ${isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)'}`,
          bgcolor: isDark ? '#0b0e14' : '#f4f6f9',
        }}
      >
        <Tooltip title={collapsed ? `Settings (${shortcutSettingsKey})` : ''} placement="right" arrow disableHoverListener={!collapsed}>
          <Box
            onClick={() => {
              if (onOpenSettings) onOpenSettings();
              else onSelectTab(27);
            }}
            role="button"
            tabIndex={0}
            aria-label="Settings"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (onOpenSettings) onOpenSettings();
                else onSelectTab(27);
              }
            }}
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: collapsed ? 'center' : 'space-between',
              px: collapsed ? 0.75 : 1.25,
              py: 0.72,
              borderRadius: 1.75,
              cursor: 'pointer',
              transition: `background-color 120ms ${EASE_OUT}, border-color 120ms ${EASE_OUT}, color 120ms ${EASE_OUT}`,
              bgcolor: activeTab === 27
                ? isDark
                  ? 'rgba(59, 130, 246, 0.14)'
                  : 'rgba(37, 99, 235, 0.09)'
                : isDark
                  ? 'rgba(255, 255, 255, 0.025)'
                  : '#ffffff',
              border: '1px solid',
              borderColor: activeTab === 27
                ? isDark ? 'rgba(59, 130, 246, 0.3)' : 'rgba(37, 99, 235, 0.25)'
                : 'divider',
              boxShadow: isDark ? 'inset 0 1px 0 rgba(255, 255, 255, 0.04)' : '0 1px 2px rgba(15, 23, 42, 0.04)',
              color: activeTab === 27
                ? isDark ? '#eef1f6' : '#0f172a'
                : isDark ? 'rgba(238, 241, 246, 0.82)' : '#334155',
              '@media (hover: hover) and (pointer: fine)': {
                '&:hover': {
                  bgcolor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#ffffff',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.18)',
                  color: isDark ? '#eef1f6' : '#0f172a',
                },
              },
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: collapsed ? 0 : 1.15 }}>
              <SettingsRoundedIcon
                sx={{
                  fontSize: 17,
                  color: activeTab === 27 ? 'primary.main' : 'text.secondary',
                }}
              />
              {!collapsed && (
                <Typography
                  variant="body2"
                  sx={{
                    fontSize: '0.8125rem',
                    fontWeight: activeTab === 27 ? 600 : 500,
                    letterSpacing: '-0.01em',
                  }}
                >
                  Settings
                </Typography>
              )}
            </Box>

            {!collapsed && shortcutSettingsKey && (
              <Box
                component="kbd"
                sx={{
                  px: 0.7,
                  py: 0.18,
                  borderRadius: 1,
                  bgcolor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#f4f6f9',
                  border: `1px solid ${isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(15, 23, 42, 0.1)'}`,
                  fontSize: '0.7rem',
                  fontFamily: MONO_FONT_FAMILY,
                  fontWeight: 500,
                  color: 'text.secondary',
                  lineHeight: 1.25,
                }}
              >
                {shortcutSettingsKey}
              </Box>
            )}
          </Box>
        </Tooltip>
      </Box>
    </Box>
  );
}
