'use client';

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Box,
  Typography,
  TextField,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  CircularProgress,
  IconButton,
  Chip,
  Paper,
  Tooltip,
  useTheme,
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import HubIcon from '@mui/icons-material/Hub';
import NetworkCheckIcon from '@mui/icons-material/NetworkCheck';
import LogoutIcon from '@mui/icons-material/Logout';
import SettingsIcon from '@mui/icons-material/Settings';
import jsyaml from 'js-yaml';
import { useQueryClient } from '@tanstack/react-query';
import { AttachedClusterPayload, ClusterConnectionTestResult } from '../types/fleet.types';
import { useCluster } from '../context/cluster-context';
import { logout } from '../hooks/use-auth';
import { EASE_OUT, MONO_FONT_FAMILY } from '../theme/theme';

export function NoClusterView() {
  const router = useRouter();
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const queryClient = useQueryClient();
  const { attachCluster, setActiveClusterId } = useCluster();

  // Cluster metadata
  const [clusterName, setClusterName] = useState('');
  const [provider, setProvider] = useState<'GCP' | 'AWS' | 'Azure' | 'Baremetal' | 'Kind' | 'Minikube' | 'OpenShift' | 'Custom'>('Custom');

  // Kubeconfig states
  const [kubeconfigRaw, setKubeconfigRaw] = useState('');
  const [selectedContext, setSelectedContext] = useState('');
  const [parsedContexts, setParsedContexts] = useState<string[]>([]);
  const [kubeconfigFileName, setKubeconfigFileName] = useState<string | null>(null);

  // Test Connection & Save states
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<ClusterConnectionTestResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Automatically parse Kubeconfig contexts when raw YAML changes
  const handleKubeconfigChange = (yamlText: string) => {
    setKubeconfigRaw(yamlText);
    setTestResult(null);
    setErrorMessage(null);

    if (!yamlText.trim()) {
      setParsedContexts([]);
      setSelectedContext('');
      return;
    }

    try {
      const parsed: any = jsyaml.load(yamlText);
      if (parsed && Array.isArray(parsed.contexts)) {
        const contexts = parsed.contexts.map((c: any) => c.name).filter(Boolean);
        setParsedContexts(contexts);
        const currentContext = parsed['current-context'] || contexts[0] || '';
        setSelectedContext(currentContext);

        // Autofill cluster name from context if empty
        if (!clusterName && currentContext) {
          setClusterName(currentContext.replace(/[^a-zA-Z0-9-_]/g, '-'));
        }
      }
    } catch {
      // Ignore intermediate YAML typing syntax errors
    }
  };

  // Handle drag-and-drop or file upload for Kubeconfig
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setKubeconfigFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      handleKubeconfigChange(content);
    };
    reader.readAsText(file);
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    setErrorMessage(null);

    const payload: Partial<AttachedClusterPayload> = {
      method: 'kubeconfig',
      kubeconfigRaw,
      contextName: selectedContext || undefined,
    };

    try {
      const res = await fetch('/api/clusters/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data: ClusterConnectionTestResult = await res.json();
      setTestResult(data);

      if (!res.ok || !data.success) {
        setErrorMessage(data.error || 'Connection check failed. Verify cluster connectivity and credentials.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Network error executing connection pre-flight check.');
    } finally {
      setTesting(false);
    }
  };

  const handleSaveCluster = async () => {
    if (!clusterName.trim()) {
      setErrorMessage('Cluster name is required.');
      return;
    }

    if (!kubeconfigRaw.trim()) {
      setErrorMessage('Kubeconfig YAML file or text is required.');
      return;
    }

    setSaving(true);
    setErrorMessage(null);

    const payload: AttachedClusterPayload = {
      name: clusterName.trim(),
      provider,
      environment: 'production',
      fleetId: 'default',
      method: 'kubeconfig',
      kubeconfigRaw,
      contextName: selectedContext || undefined,
      version: testResult?.version,
      nodeCount: testResult?.nodeCount,
    };

    try {
      const res = await fetch('/api/clusters/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMessage(data.error || 'Failed to save cluster to NextKube vault.');
        return;
      }

      attachCluster(payload);
      await queryClient.invalidateQueries({ queryKey: ['clustersList'] });
      const targetId = data.cluster?.id || clusterName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      setActiveClusterId(targetId);
      window.location.href = `/clusters/${targetId}`;
    } catch (err: any) {
      setErrorMessage(err.message || 'Error saving cluster to vault.');
    } finally {
      setSaving(false);
    }
  };

  const isFormValid = useMemo(() => {
    return Boolean(clusterName.trim() && kubeconfigRaw.trim());
  }, [clusterName, kubeconfigRaw]);

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', bgcolor: 'background.default' }}>
      {/* Top Header */}
      <Box
        component="header"
        sx={{
          py: 1.25,
          px: 3,
          bgcolor: 'background.paper',
          borderBottom: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Chip
            label="No cluster connected"
            size="small"
            color="warning"
            variant="outlined"
            sx={{ fontWeight: 600, height: 24, fontSize: '0.72rem', borderRadius: 1.5 }}
          />
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <Button
            variant="outlined"
            size="small"
            startIcon={<SettingsIcon sx={{ fontSize: '1rem !important' }} />}
            onClick={() => router.push('/settings')}
            sx={{
              fontWeight: 500,
              fontSize: '0.78rem',
              borderRadius: 1.5,
              borderColor: 'divider',
              color: 'text.primary',
              height: 30,
              px: 1.5,
            }}
          >
            Settings
          </Button>

          <Tooltip title="Sign out of NextKube">
            <IconButton
              aria-label="Sign out of NextKube"
              onClick={() => logout()}
              size="small"
              sx={{
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1.5,
                p: 0.7,
                color: 'text.secondary',
                '&:hover': { color: 'error.main', borderColor: 'error.main' },
              }}
            >
              <LogoutIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Main Centered Onboarding Dropzone Card */}
      <Box sx={{ flexGrow: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: { xs: 2, md: 4 } }}>
        <Paper
          elevation={0}
          sx={{
            width: '100%',
            maxWidth: 740,
            p: { xs: 3, sm: 4 },
            borderRadius: 2.5,
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.11)' : 'rgba(15, 23, 42, 0.1)',
            boxShadow: isDark
              ? '0 24px 48px -12px rgba(0, 0, 0, 0.6)'
              : '0 18px 36px -12px rgba(15, 23, 42, 0.08)',
          }}
        >
          {/* Header */}
          <Box sx={{ mb: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1 }}>
              <Box
                sx={{
                  width: 40,
                  height: 40,
                  borderRadius: 2,
                  bgcolor: isDark ? 'rgba(59, 130, 246, 0.12)' : 'rgba(37, 99, 235, 0.08)',
                  border: '1px solid',
                  borderColor: isDark ? 'rgba(59, 130, 246, 0.25)' : 'rgba(37, 99, 235, 0.2)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <HubIcon sx={{ color: 'primary.main', fontSize: 22 }} />
              </Box>
              <Box>
                <Typography variant="h5" sx={{ fontWeight: 600, color: 'text.primary', letterSpacing: '-0.02em' }}>
                  Connect a Kubernetes Cluster
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
                  Provide a <code style={{ fontFamily: MONO_FONT_FAMILY, fontWeight: 600 }}>kubeconfig</code> file or paste YAML to inspect workloads, nodes, and logs.
                </Typography>
              </Box>
            </Box>
          </Box>

          {/* Form Fields */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.25 }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr' }, gap: 2 }}>
              <TextField
                label="Cluster Name"
                placeholder="e.g. production-us-east"
                size="small"
                required
                value={clusterName}
                onChange={(e) => setClusterName(e.target.value)}
                slotProps={{
                  input: {
                    sx: {
                      bgcolor: isDark ? '#0a0c10' : '#f9fafb',
                      borderRadius: 1.5,
                    },
                  },
                }}
              />

              <FormControl size="small">
                <InputLabel id="provider-select-label">Provider</InputLabel>
                <Select
                  labelId="provider-select-label"
                  value={provider}
                  label="Provider"
                  onChange={(e) => setProvider(e.target.value as any)}
                  sx={{
                    bgcolor: isDark ? '#0a0c10' : '#f9fafb',
                    borderRadius: 1.5,
                  }}
                >
                  <MenuItem value="GCP">GCP (GKE)</MenuItem>
                  <MenuItem value="AWS">AWS (EKS)</MenuItem>
                  <MenuItem value="Azure">Azure (AKS)</MenuItem>
                  <MenuItem value="Kind">KinD</MenuItem>
                  <MenuItem value="Minikube">Minikube</MenuItem>
                  <MenuItem value="Baremetal">Baremetal / K3s</MenuItem>
                  <MenuItem value="OpenShift">OpenShift</MenuItem>
                  <MenuItem value="Custom">Custom / Other</MenuItem>
                </Select>
              </FormControl>
            </Box>

            {/* File Upload Drop Zone */}
            <Box
              component="label"
              sx={{
                p: 2.75,
                borderRadius: 2,
                border: '1.5px dashed',
                borderColor: isDark ? 'rgba(59, 130, 246, 0.35)' : 'rgba(37, 99, 235, 0.35)',
                bgcolor: isDark ? 'rgba(59, 130, 246, 0.04)' : 'rgba(37, 99, 235, 0.03)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'column',
                cursor: 'pointer',
                transition: `border-color 150ms ${EASE_OUT}, background-color 150ms ${EASE_OUT}`,
                '@media (hover: hover) and (pointer: fine)': {
                  '&:hover': {
                    borderColor: 'primary.main',
                    bgcolor: isDark ? 'rgba(59, 130, 246, 0.08)' : 'rgba(37, 99, 235, 0.06)',
                  },
                },
              }}
            >
              <input type="file" accept=".yaml,.yml,.conf" hidden onChange={handleFileUpload} />
              <CloudUploadIcon sx={{ color: 'primary.main', fontSize: 32, mb: 0.75 }} />
              <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.primary', mb: 0.25 }}>
                {kubeconfigFileName ? `Selected: ${kubeconfigFileName}` : 'Drop .kube/config here or click to browse'}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                Supports .yaml, .yml, and .conf kubeconfig files
              </Typography>
            </Box>

            {/* Context Selector if multiple contexts found */}
            {parsedContexts.length > 0 && (
              <FormControl size="small" fullWidth>
                <InputLabel id="context-select-label">
                  Select Context ({parsedContexts.length} detected)
                </InputLabel>
                <Select
                  labelId="context-select-label"
                  value={selectedContext}
                  label={`Select Context (${parsedContexts.length} detected)`}
                  onChange={(e) => setSelectedContext(e.target.value)}
                  sx={{
                    bgcolor: isDark ? '#0a0c10' : '#f9fafb',
                    borderRadius: 1.5,
                  }}
                >
                  {parsedContexts.map((ctx) => (
                    <MenuItem key={ctx} value={ctx}>
                      {ctx}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}

            {/* Raw YAML Paste Area */}
            <Box>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500, mb: 0.6, display: 'block' }}>
                Or paste kubeconfig YAML
              </Typography>
              <TextField
                fullWidth
                multiline
                rows={7}
                placeholder={`apiVersion: v1
kind: Config
clusters:
- cluster:
    server: https://127.0.0.1:6443
    certificate-authority-data: ...
  name: kubernetes
contexts:
- context:
    cluster: kubernetes
    user: admin
  name: default
current-context: default
users:
- name: admin
  user:
    client-certificate-data: ...`}
                value={kubeconfigRaw}
                onChange={(e) => handleKubeconfigChange(e.target.value)}
                slotProps={{
                  input: {
                    sx: {
                      fontFamily: MONO_FONT_FAMILY,
                      fontSize: '0.78rem',
                      bgcolor: isDark ? '#0a0c10' : '#f9fafb',
                      borderRadius: 1.5,
                    },
                  },
                }}
              />
            </Box>

            {/* Pre-flight Connection Result Alerts */}
            {testResult && (
              <Box>
                {testResult.success ? (
                  <Alert
                    severity="success"
                    icon={<CheckCircleIcon fontSize="inherit" />}
                    sx={{
                      bgcolor: isDark ? 'rgba(16, 185, 129, 0.1)' : '#ecfdf5',
                      color: isDark ? '#34d399' : '#047857',
                      border: '1px solid',
                      borderColor: isDark ? 'rgba(16, 185, 129, 0.25)' : '#a7f3d0',
                      borderRadius: 1.5,
                    }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      Connection verified
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                      {testResult.version && <Chip label={`K8s ${testResult.version}`} size="small" color="success" />}
                      {testResult.nodeCount !== undefined && (
                        <Chip label={`${testResult.nodeCount} ${testResult.nodeCount === 1 ? 'node' : 'nodes'}`} size="small" color="success" />
                      )}
                      {testResult.latencyMs !== undefined && (
                        <Chip label={`${testResult.latencyMs}ms latency`} size="small" variant="outlined" />
                      )}
                    </Box>
                  </Alert>
                ) : (
                  <Alert
                    severity="error"
                    icon={<ErrorIcon fontSize="inherit" />}
                    sx={{
                      bgcolor: isDark ? 'rgba(239, 68, 68, 0.1)' : '#fef2f2',
                      color: isDark ? '#f87171' : '#b91c1c',
                      border: '1px solid',
                      borderColor: isDark ? 'rgba(239, 68, 68, 0.25)' : '#fecaca',
                      borderRadius: 1.5,
                    }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      Connection failed
                    </Typography>
                    <Typography variant="caption">{testResult.error}</Typography>
                  </Alert>
                )}
              </Box>
            )}

            {errorMessage && !testResult && (
              <Alert
                severity="error"
                sx={{
                  bgcolor: isDark ? 'rgba(239, 68, 68, 0.1)' : '#fef2f2',
                  color: isDark ? '#f87171' : '#b91c1c',
                  border: '1px solid',
                  borderColor: isDark ? 'rgba(239, 68, 68, 0.25)' : '#fecaca',
                  borderRadius: 1.5,
                }}
              >
                {errorMessage}
              </Alert>
            )}

            {/* Action Buttons */}
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, mt: 0.5 }}>
              <Button
                variant="outlined"
                onClick={handleTestConnection}
                disabled={testing || !isFormValid}
                startIcon={testing ? <CircularProgress size={15} color="inherit" /> : <NetworkCheckIcon />}
                sx={{
                  fontWeight: 500,
                  borderRadius: 1.5,
                  px: 2.25,
                }}
              >
                {testing ? 'Testing connection...' : 'Test connection'}
              </Button>

              <Button
                variant="contained"
                color="primary"
                onClick={handleSaveCluster}
                disabled={saving || !isFormValid}
                startIcon={saving ? <CircularProgress size={15} color="inherit" /> : <HubIcon />}
                sx={{
                  fontWeight: 600,
                  borderRadius: 1.5,
                  px: 2.75,
                }}
              >
                {saving ? 'Connecting...' : 'Connect cluster'}
              </Button>
            </Box>
          </Box>
        </Paper>
      </Box>
    </Box>
  );
}
