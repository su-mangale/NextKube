'use client';

import React, { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  IconButton,
  InputAdornment,
  InputLabel,
  MenuItem,
  Select,
  Switch,
  TextField,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import RocketLaunchRoundedIcon from '@mui/icons-material/RocketLaunchRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import FolderOpenRoundedIcon from '@mui/icons-material/FolderOpenRounded';
import KeyRoundedIcon from '@mui/icons-material/KeyRounded';
import PublishedWithChangesRoundedIcon from '@mui/icons-material/PublishedWithChangesRounded';
import CodeRoundedIcon from '@mui/icons-material/CodeRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import VisibilityOffRoundedIcon from '@mui/icons-material/VisibilityOffRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import ExpandLessRoundedIcon from '@mui/icons-material/ExpandLessRounded';
import { MONO_FONT_FAMILY } from '../theme/theme';
import {
  deployFluxApplicationRequest,
  type DeployFluxApplicationPayload,
  type DeployFluxApplicationResponse,
} from '../api/dashboard.api';

export interface DeployGitOpsAppDialogProps {
  open: boolean;
  onClose: () => void;
  clusterId: string;
  onDeployed: (updatedState: DeployFluxApplicationResponse) => void;
}

type AuthMode = 'none' | 'token' | 'existing-secret';

export const DeployGitOpsAppDialog: React.FC<DeployGitOpsAppDialogProps> = ({
  open,
  onClose,
  clusterId,
  onDeployed,
}) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const [name, setName] = useState('');
  const [sourceType, setSourceType] = useState<'GitRepository' | 'OCIRepository' | 'Bucket'>('GitRepository');
  const [sourceUrl, setSourceUrl] = useState('');
  const [branchOrTag, setBranchOrTag] = useState('main');
  const [path, setPath] = useState('./deploy');
  const [fluxNamespace, setFluxNamespace] = useState('flux-system');
  const [targetNamespace, setTargetNamespace] = useState('');
  const [createNamespaces, setCreateNamespaces] = useState(true);
  const [interval, setInterval] = useState('1m');
  const [prune, setPrune] = useState(true);
  const [wait, setWait] = useState(true);
  const [force, setForce] = useState(false);

  // Git/Source Auth
  const [authMode, setAuthMode] = useState<AuthMode>('none');
  const [gitUsername, setGitUsername] = useState('x-access-token');
  const [gitToken, setGitToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [existingSecretName, setExistingSecretName] = useState('');

  // Optional Image Automation
  const [enableImageAuto, setEnableImageAuto] = useState(false);
  const [imageRepository, setImageRepository] = useState('');
  const [imageInterval, setImageInterval] = useState('2m');
  const [policyType, setPolicyType] = useState<'semver' | 'alphabetical' | 'numerical'>('semver');
  const [policyPattern, setPolicyPattern] = useState('>=0.0.0');
  const [commitAuthorName, setCommitAuthorName] = useState('fluxcdbot');
  const [commitAuthorEmail, setCommitAuthorEmail] = useState('fluxcdbot@users.noreply.github.com');

  const [showYamlPreview, setShowYamlPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sanitizedName = useMemo(() => {
    return name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 63);
  }, [name]);

  const sanitizedFluxNs = useMemo(
    () =>
      fluxNamespace
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-')
        .replace(/^-+|-+$/g, '') || 'flux-system',
    [fluxNamespace]
  );

  const normalizedPath = useMemo(() => {
    const raw = path.trim() || './deploy';
    return raw === '.' || raw.startsWith('./') || raw.startsWith('/') ? raw : `./${raw}`;
  }, [path]);

  const previewYaml = useMemo(() => {
    const app = sanitizedName || 'my-app';
    const refBranch = branchOrTag.trim() || (sourceType === 'OCIRepository' ? 'latest' : 'main');
    const secretName =
      authMode === 'token'
        ? `${app}-git-auth`
        : authMode === 'existing-secret' && existingSecretName.trim()
        ? existingSecretName.trim()
        : undefined;

    const docs: string[] = [];

    if (authMode === 'token' && gitToken.trim()) {
      docs.push(
        [
          'apiVersion: v1',
          'kind: Secret',
          'metadata:',
          `  name: ${app}-git-auth`,
          `  namespace: ${sanitizedFluxNs}`,
          'type: Opaque',
          'stringData:',
          `  username: ${gitUsername.trim() || 'x-access-token'}`,
          '  password: "<REDACTED_TOKEN>"',
        ].join('\n')
      );
    }

    if (sourceType === 'GitRepository') {
      docs.push(
        [
          'apiVersion: source.toolkit.fluxcd.io/v1',
          'kind: GitRepository',
          'metadata:',
          `  name: ${app}`,
          `  namespace: ${sanitizedFluxNs}`,
          'spec:',
          `  interval: ${interval}`,
          `  url: ${sourceUrl.trim() || 'https://github.com/org/repo.git'}`,
          '  ref:',
          `    branch: ${refBranch}`,
          ...(secretName ? [`  secretRef:\n    name: ${secretName}`] : []),
        ].join('\n')
      );
    } else if (sourceType === 'OCIRepository') {
      docs.push(
        [
          'apiVersion: source.toolkit.fluxcd.io/v1beta2',
          'kind: OCIRepository',
          'metadata:',
          `  name: ${app}`,
          `  namespace: ${sanitizedFluxNs}`,
          'spec:',
          `  interval: ${interval}`,
          `  url: ${sourceUrl.trim() || 'oci://ghcr.io/org/manifests'}`,
          '  ref:',
          `    tag: ${refBranch}`,
          ...(secretName ? [`  secretRef:\n    name: ${secretName}`] : []),
        ].join('\n')
      );
    } else {
      docs.push(
        [
          'apiVersion: source.toolkit.fluxcd.io/v1beta2',
          'kind: Bucket',
          'metadata:',
          `  name: ${app}`,
          `  namespace: ${sanitizedFluxNs}`,
          'spec:',
          `  interval: ${interval}`,
          '  provider: generic',
          `  endpoint: ${sourceUrl.trim() || 'minio.monitoring.svc:9000/manifests'}`,
          ...(secretName ? [`  secretRef:\n    name: ${secretName}`] : []),
        ].join('\n')
      );
    }

    docs.push(
      [
        'apiVersion: kustomize.toolkit.fluxcd.io/v1',
        'kind: Kustomization',
        'metadata:',
        `  name: ${app}`,
        `  namespace: ${sanitizedFluxNs}`,
        'spec:',
        `  interval: ${interval}`,
        `  path: "${normalizedPath}"`,
        `  prune: ${prune}`,
        `  wait: ${wait}`,
        `  force: ${force}`,
        ...(targetNamespace.trim() ? [`  targetNamespace: ${targetNamespace.trim()}`] : []),
        '  sourceRef:',
        `    kind: ${sourceType}`,
        `    name: ${app}`,
        `    namespace: ${sanitizedFluxNs}`,
      ].join('\n')
    );

    if (sourceType === 'GitRepository' && enableImageAuto && imageRepository.trim()) {
      docs.push(
        [
          'apiVersion: image.toolkit.fluxcd.io/v1',
          'kind: ImageRepository',
          'metadata:',
          `  name: ${app}`,
          `  namespace: ${sanitizedFluxNs}`,
          'spec:',
          `  image: ${imageRepository.trim()}`,
          `  interval: ${imageInterval}`,
          '---',
          'apiVersion: image.toolkit.fluxcd.io/v1',
          'kind: ImagePolicy',
          'metadata:',
          `  name: ${app}`,
          `  namespace: ${sanitizedFluxNs}`,
          'spec:',
          '  imageRepositoryRef:',
          `    name: ${app}`,
          `  policy:\n    ${policyType}: { ... }`,
          '---',
          'apiVersion: image.toolkit.fluxcd.io/v1',
          'kind: ImageUpdateAutomation',
          'metadata:',
          `  name: ${app}`,
          `  namespace: ${sanitizedFluxNs}`,
          'spec:',
          `  interval: ${imageInterval}`,
          '  sourceRef:',
          '    kind: GitRepository',
          `    name: ${app}`,
          `  update:\n    path: "${normalizedPath}"\n    strategy: Setters`,
        ].join('\n')
      );
    }

    return docs.join('\n---\n');
  }, [
    authMode,
    branchOrTag,
    enableImageAuto,
    existingSecretName,
    force,
    gitToken,
    gitUsername,
    imageInterval,
    imageRepository,
    interval,
    normalizedPath,
    policyType,
    prune,
    sanitizedFluxNs,
    sanitizedName,
    sourceType,
    sourceUrl,
    targetNamespace,
    wait,
  ]);

  const handleSourceTypeChange = (nextType: 'GitRepository' | 'OCIRepository' | 'Bucket') => {
    setSourceType(nextType);
    if (nextType === 'OCIRepository' && branchOrTag === 'main') {
      setBranchOrTag('latest');
    } else if (nextType === 'GitRepository' && branchOrTag === 'latest') {
      setBranchOrTag('main');
    }
    if (nextType !== 'GitRepository') {
      setEnableImageAuto(false);
    }
  };

  const handleSubmit = async () => {
    if (!sanitizedName || !sourceUrl.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const payload: DeployFluxApplicationPayload = {
        name: sanitizedName,
        fluxNamespace: sanitizedFluxNs,
        targetNamespace: targetNamespace.trim() || undefined,
        createNamespaces,
        sourceType,
        sourceUrl: sourceUrl.trim(),
        branchOrTag: branchOrTag.trim() || undefined,
        path: normalizedPath,
        interval,
        prune,
        wait,
        force,
        ...(authMode === 'token' && gitToken.trim()
          ? {
              gitAuth: {
                username: gitUsername.trim() || 'x-access-token',
                token: gitToken.trim(),
                secretName: `${sanitizedName}-git-auth`,
              },
            }
          : authMode === 'existing-secret' && existingSecretName.trim()
          ? {
              gitAuth: {
                secretName: existingSecretName.trim(),
              },
            }
          : {}),
        ...(sourceType === 'GitRepository' && enableImageAuto && imageRepository.trim()
          ? {
              imageAutomation: {
                enabled: true,
                imageRepository: imageRepository.trim(),
                imageInterval,
                policyType,
                policyPattern: policyPattern.trim() || undefined,
                gitBranch: branchOrTag.trim() || 'main',
                commitAuthorName: commitAuthorName.trim() || 'fluxcdbot',
                commitAuthorEmail: commitAuthorEmail.trim() || 'fluxcdbot@users.noreply.github.com',
              },
            }
          : {}),
      };

      const updatedState = await deployFluxApplicationRequest(clusterId, payload);
      onDeployed(updatedState);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to bootstrap GitOps application on cluster.');
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit =
    Boolean(sanitizedName) &&
    Boolean(sourceUrl.trim()) &&
    (authMode !== 'token' || Boolean(gitToken.trim())) &&
    (authMode !== 'existing-secret' || Boolean(existingSecretName.trim())) &&
    (!enableImageAuto || Boolean(imageRepository.trim()));

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : onClose}
      maxWidth="md"
      fullWidth
      slotProps={{
        paper: {
          sx: {
            borderRadius: 2.5,
            bgcolor: isDark ? '#0f1422' : '#ffffff',
            border: `1px solid ${theme.palette.divider}`,
          },
        },
      }}
    >
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pb: 1.5,
          borderBottom: `1px solid ${theme.palette.divider}`,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <Box
            sx={{
              width: 34,
              height: 34,
              borderRadius: 1.75,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: isDark ? 'rgba(16, 185, 129, 0.14)' : 'rgba(16, 185, 129, 0.1)',
              color: 'success.main',
            }}
          >
            <RocketLaunchRoundedIcon fontSize="small" />
          </Box>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
              Deploy Application via GitOps
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Bootstraps FluxCD Source, Kustomization, credentials Secret, and optional Image Loop on the cluster automatically.
            </Typography>
          </Box>
        </Box>
        <IconButton
          size="small"
          aria-label="Close Deploy Application dialog"
          disabled={submitting}
          onClick={onClose}
        >
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ pt: 2.25, display: 'flex', flexDirection: 'column', gap: 2.25 }}>
        {errorMsg && (
          <Alert severity="error" onClose={() => setErrorMsg(null)}>
            {errorMsg}
          </Alert>
        )}

        {/* 1. SOT & Manifest Location */}
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.85, mb: 1.25 }}>
            <FolderOpenRoundedIcon sx={{ fontSize: 17, color: 'primary.main' }} />
            <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
              1. Source of Truth (SOT) &amp; Manifests Path
            </Typography>
            {sanitizedName && (
              <Chip
                size="small"
                label={`Resource: ${sanitizedName}`}
                sx={{ height: 22, fontSize: '0.7rem', fontFamily: MONO_FONT_FAMILY }}
              />
            )}
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 180px' }, gap: 1.5, mb: 1.5 }}>
            <TextField
              label="Application Name *"
              size="small"
              fullWidth
              required
              placeholder="e.g. payments-api"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <FormControl size="small" fullWidth>
              <InputLabel>SOT Kind</InputLabel>
              <Select
                label="SOT Kind"
                value={sourceType}
                onChange={(e) => handleSourceTypeChange(e.target.value as 'GitRepository' | 'OCIRepository' | 'Bucket')}
              >
                <MenuItem value="GitRepository">GitRepository</MenuItem>
                <MenuItem value="OCIRepository">OCIRepository</MenuItem>
                <MenuItem value="Bucket">S3 / Bucket</MenuItem>
              </Select>
            </FormControl>
          </Box>

          <TextField
            label="SOT Repository URL *"
            size="small"
            fullWidth
            required
            placeholder={
              sourceType === 'GitRepository'
                ? 'https://github.com/org/app-manifests.git'
                : sourceType === 'OCIRepository'
                ? 'oci://ghcr.io/org/app-manifests'
                : 's3.amazonaws.com/manifests-bucket'
            }
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            sx={{ mb: 1.5 }}
          />

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
            <TextField
              label={sourceType === 'OCIRepository' ? 'OCI Tag' : 'Branch / Tag'}
              size="small"
              fullWidth
              placeholder={sourceType === 'OCIRepository' ? 'latest' : 'main'}
              value={branchOrTag}
              onChange={(e) => setBranchOrTag(e.target.value)}
            />
            <TextField
              label="Manifests Directory Path *"
              size="small"
              fullWidth
              placeholder="./deploy"
              helperText="Folder with Kustomization or Kubernetes YAML manifests"
              value={path}
              onChange={(e) => setPath(e.target.value)}
            />
          </Box>
        </Box>

        <Divider />

        {/* 2. Target Cluster & Kustomization Policy */}
        <Box>
          <Typography variant="subtitle2" sx={{ fontWeight: 800, mb: 1.25 }}>
            2. Namespace Targeting &amp; Reconciliation Policy
          </Typography>

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 140px' }, gap: 1.5, mb: 1 }}>
            <TextField
              label="Flux Control Namespace"
              size="small"
              fullWidth
              placeholder="flux-system"
              helperText="Where Flux CRDs live (e.g. flux-system)"
              value={fluxNamespace}
              onChange={(e) => setFluxNamespace(e.target.value)}
            />
            <TextField
              label="Target Deploy Namespace (Optional)"
              size="small"
              fullWidth
              placeholder="Leave blank to use manifest metadata"
              helperText="Overrides spec.targetNamespace"
              value={targetNamespace}
              onChange={(e) => setTargetNamespace(e.target.value)}
            />
            <FormControl size="small" fullWidth>
              <InputLabel>Interval</InputLabel>
              <Select label="Interval" value={interval} onChange={(e) => setInterval(e.target.value)}>
                <MenuItem value="1m">1m</MenuItem>
                <MenuItem value="2m">2m</MenuItem>
                <MenuItem value="5m">5m</MenuItem>
                <MenuItem value="10m">10m</MenuItem>
              </Select>
            </FormControl>
          </Box>

          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
            <FormControlLabel
              control={<Switch size="small" checked={prune} onChange={(e) => setPrune(e.target.checked)} />}
              label={<Typography variant="body2">Prune deleted resources</Typography>}
            />
            <FormControlLabel
              control={<Switch size="small" checked={wait} onChange={(e) => setWait(e.target.checked)} />}
              label={<Typography variant="body2">Wait for health readiness</Typography>}
            />
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={createNamespaces}
                  onChange={(e) => setCreateNamespaces(e.target.checked)}
                />
              }
              label={<Typography variant="body2">Create target namespace automatically</Typography>}
            />
            <FormControlLabel
              control={<Switch size="small" checked={force} onChange={(e) => setForce(e.target.checked)} />}
              label={<Typography variant="body2">Force SSA apply</Typography>}
            />
          </Box>
        </Box>

        <Divider />

        {/* 3. Credentials */}
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1.25 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.85 }}>
              <KeyRoundedIcon sx={{ fontSize: 17, color: 'warning.main' }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                3. Repository Credentials (Optional)
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', gap: 0.75 }}>
              {(
                [
                  { id: 'none', label: 'Public / None' },
                  { id: 'token', label: 'Create Auth Secret' },
                  { id: 'existing-secret', label: 'Existing Secret' },
                ] as const
              ).map((m) => (
                <Chip
                  key={m.id}
                  size="small"
                  clickable
                  label={m.label}
                  color={authMode === m.id ? 'primary' : 'default'}
                  variant={authMode === m.id ? 'filled' : 'outlined'}
                  onClick={() => setAuthMode(m.id)}
                  sx={{ height: 24, fontSize: '0.72rem', fontWeight: 700 }}
                />
              ))}
            </Box>
          </Box>

          {authMode === 'token' && (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '200px 1fr' }, gap: 1.5 }}>
              <TextField
                label="Username"
                size="small"
                fullWidth
                value={gitUsername}
                onChange={(e) => setGitUsername(e.target.value)}
              />
              <TextField
                label="Personal Access Token / Password *"
                size="small"
                fullWidth
                type={showToken ? 'text' : 'password'}
                placeholder="github_pat_... or glpat-..."
                value={gitToken}
                onChange={(e) => setGitToken(e.target.value)}
                slotProps={{
                  input: {
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          aria-label={showToken ? 'Hide token' : 'Show token'}
                          onClick={() => setShowToken((v) => !v)}
                        >
                          {showToken ? <VisibilityOffRoundedIcon fontSize="small" /> : <VisibilityRoundedIcon fontSize="small" />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  },
                }}
              />
            </Box>
          )}

          {authMode === 'existing-secret' && (
            <TextField
              label="Existing Kubernetes Secret Name *"
              size="small"
              fullWidth
              placeholder={`e.g. ${sanitizedName || 'portlight'}-git-auth (must exist in ${sanitizedFluxNs})`}
              value={existingSecretName}
              onChange={(e) => setExistingSecretName(e.target.value)}
            />
          )}
        </Box>

        {/* 4. Optional Image Automation */}
        {sourceType === 'GitRepository' && (
          <>
            <Divider />
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: enableImageAuto ? 1.25 : 0 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.85 }}>
                  <PublishedWithChangesRoundedIcon sx={{ fontSize: 17, color: 'info.main' }} />
                  <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                    4. Automated Image Updates (ImageReflector / Automation)
                  </Typography>
                </Box>
                <Switch
                  size="small"
                  checked={enableImageAuto}
                  onChange={(e) => setEnableImageAuto(e.target.checked)}
                />
              </Box>

              <Collapse in={enableImageAuto}>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 130px' }, gap: 1.5, mb: 1.5 }}>
                  <TextField
                    label="Container Image Repository *"
                    size="small"
                    fullWidth
                    placeholder="ghcr.io/org/app"
                    value={imageRepository}
                    onChange={(e) => setImageRepository(e.target.value)}
                  />
                  <FormControl size="small" fullWidth>
                    <InputLabel>Scan Interval</InputLabel>
                    <Select label="Scan Interval" value={imageInterval} onChange={(e) => setImageInterval(e.target.value)}>
                      <MenuItem value="1m">1m</MenuItem>
                      <MenuItem value="2m">2m</MenuItem>
                      <MenuItem value="5m">5m</MenuItem>
                    </Select>
                  </FormControl>
                </Box>

                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '160px 1fr 1fr' }, gap: 1.5 }}>
                  <FormControl size="small" fullWidth>
                    <InputLabel>Policy</InputLabel>
                    <Select
                      label="Policy"
                      value={policyType}
                      onChange={(e) => {
                        const next = e.target.value as 'semver' | 'alphabetical' | 'numerical';
                        setPolicyType(next);
                        setPolicyPattern(next === 'semver' ? '>=0.0.0' : 'desc');
                      }}
                    >
                      <MenuItem value="semver">SemVer</MenuItem>
                      <MenuItem value="alphabetical">Alphabetical</MenuItem>
                      <MenuItem value="numerical">Numerical</MenuItem>
                    </Select>
                  </FormControl>
                  <TextField
                    label={policyType === 'semver' ? 'SemVer Range' : 'Order (asc / desc)'}
                    size="small"
                    fullWidth
                    value={policyPattern}
                    onChange={(e) => setPolicyPattern(e.target.value)}
                  />
                  <TextField
                    label="Commit Author Email"
                    size="small"
                    fullWidth
                    value={commitAuthorEmail}
                    onChange={(e) => setCommitAuthorEmail(e.target.value)}
                  />
                </Box>
                <TextField
                  label="Commit Author Name"
                  size="small"
                  fullWidth
                  sx={{ mt: 1.25 }}
                  value={commitAuthorName}
                  onChange={(e) => setCommitAuthorName(e.target.value)}
                />
              </Collapse>
            </Box>
          </>
        )}

        {/* Manifest Preview */}
        <Box
          sx={{
            border: `1px solid ${theme.palette.divider}`,
            borderRadius: 1.5,
            overflow: 'hidden',
            bgcolor: isDark ? '#070b14' : '#f8fafc',
          }}
        >
          <Button
            fullWidth
            size="small"
            onClick={() => setShowYamlPreview((v) => !v)}
            endIcon={showYamlPreview ? <ExpandLessRoundedIcon /> : <ExpandMoreRoundedIcon />}
            startIcon={<CodeRoundedIcon fontSize="small" />}
            sx={{
              justifyContent: 'space-between',
              px: 1.5,
              py: 0.75,
              textTransform: 'none',
              fontWeight: 700,
              color: 'text.secondary',
            }}
          >
            Preview Generated FluxCD Manifests YAML
          </Button>
          <Collapse in={showYamlPreview}>
            <Box
              component="pre"
              sx={{
                m: 0,
                p: 1.5,
                maxHeight: 240,
                overflow: 'auto',
                fontFamily: MONO_FONT_FAMILY,
                fontSize: '0.73rem',
                lineHeight: 1.5,
                borderTop: `1px solid ${theme.palette.divider}`,
              }}
            >
              {previewYaml}
            </Box>
          </Collapse>
        </Box>
      </DialogContent>

      <DialogActions sx={{ p: 2, px: 3, borderTop: `1px solid ${theme.palette.divider}`, justifyContent: 'space-between' }}>
        <Typography variant="caption" color="text.secondary">
          Resources are applied directly via Kubernetes API and reconciled immediately.
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Tooltip title={canSubmit ? 'Create manifests and start Flux deployment' : 'Enter App Name, SOT URL, and required fields'}>
            <span>
              <Button
                variant="contained"
                color="success"
                startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <RocketLaunchRoundedIcon fontSize="small" />}
                disabled={submitting || !canSubmit}
                onClick={handleSubmit}
                sx={{ fontWeight: 700, textTransform: 'none' }}
              >
                {submitting ? 'Bootstrapping...' : 'Deploy Application'}
              </Button>
            </span>
          </Tooltip>
        </Box>
      </DialogActions>
    </Dialog>
  );
};
