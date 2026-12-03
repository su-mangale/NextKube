# Portlight FluxCD Image Automation

These manifests configure end-to-end FluxCD GitOps continuous delivery and automated container image updates for `ghcr.io/su-mangale/portlight` using `image.toolkit.fluxcd.io/v1` (compatible with FluxCD v2.3+ / `image-reflector-controller` & `image-automation-controller` v1.x).

## Files Included

1. **`gitrepository.yaml`** — Watches `https://github.com/su-mangale/PortLight.git` (`production` branch).
2. **`imagerepository.yaml`** — Scans `ghcr.io/su-mangale/portlight` every `2m` for new CI builds.
3. **`imagepolicy.yaml`** — Selects the newest immutable timestamped CI tag matching `YYYYMMDDTHHMMSSZ-sha-<commit>` (emitted by `.github/workflows/_reusable-build.yml`).
4. **`imageupdateautomation.yaml`** — Commits updated image tags back to `./deploy` on branch `production` using Flux setters.
5. **`flux-kustomization.yaml`** — Continuously reconciles `./deploy` into namespace `portlight-system`.
6. **`kustomization.yaml`** — Kustomize bundle to apply all Flux resources with `kubectl apply -k deploy/flux`.

## Setup Steps

### 1. Create Git Write-Back Auth Secret
`ImageUpdateAutomation` requires write credentials to push image-tag commits back to GitHub. Create a Secret in `portlight-system` (or your Flux namespace such as `kommander-flux` / `flux-system`):

```bash
kubectl -n portlight-system create secret generic portlight-git-auth \
  --from-literal=username=x-access-token \
  --from-literal=password=<YOUR_GITHUB_PAT>
```

Then uncomment `spec.secretRef` in `gitrepository.yaml` (and add a `ghcr-pull-secret` if `ghcr.io/su-mangale/portlight` is private).

### 2. Application Manifests & Flux ImagePolicy Marker
[deploy/portlight.yaml](../portlight.yaml) (`Deployment` + `LoadBalancer Service`) and [deploy/kustomization.yaml](../kustomization.yaml) (`portlight-rbac.yaml` + `portlight.yaml`) are pre-configured for this pipeline:
- `spec.template.spec.serviceAccountName: portlight` binds pods to `deploy/portlight-rbac.yaml` for shared `portlight-vault` Secret persistence.
- Container `image:` already carries `# {"$imagepolicy": "portlight-system:portlight"}` so `ImageUpdateAutomation` updates only the immutable image tag in place.
- `.github/workflows/build-portlight.yml` only builds on `src/**`, `public/**`, config, and workflow changes, so Flux's commits back to `./deploy` will **not** trigger recursive CI builds.
- `deploy/kustomization.yaml` scopes Flux's `Kustomization` (`prune: true`) strictly to `portlight-rbac.yaml` and `portlight.yaml`, leaving `portlight-secrets` and `deploy/flux/` untouched.

> **Note:** If you apply `deploy/flux/` into `kommander-flux` or `flux-system` instead of `portlight-system`, update `metadata.namespace` across `deploy/flux/*.yaml` and update the marker comment in `deploy/portlight.yaml` to match (`# {"$imagepolicy": "<namespace>:portlight"}`). Also ensure your RBAC `role/clusterrole` allows Flux controllers in that namespace, or place them directly in `kommander-flux` / `flux-system`.

### 3. Apply to Cluster

```bash
kubectl apply -k deploy/flux
```
