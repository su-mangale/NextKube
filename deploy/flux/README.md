# NextKube FluxCD Image Automation

These manifests configure end-to-end FluxCD GitOps continuous delivery and automated container image updates for `ghcr.io/su-mangale/nextkube` using `image.toolkit.fluxcd.io/v1` (compatible with FluxCD v2.3+ / `image-reflector-controller` & `image-automation-controller` v1.x).

## Files Included

1. **`gitrepository.yaml`** — Watches `https://github.com/su-mangale/NextKube.git` (`production` branch).
2. **`imagerepository.yaml`** — Scans `ghcr.io/su-mangale/nextkube` every `2m` for new CI builds.
3. **`imagepolicy.yaml`** — Selects the newest immutable timestamped CI tag matching `YYYYMMDDTHHMMSSZ-sha-<commit>` (emitted by `.github/workflows/_reusable-build.yml`).
4. **`imageupdateautomation.yaml`** — Commits updated image tags back to `./deploy` on branch `production` using Flux setters.
5. **`flux-kustomization.yaml`** — Continuously reconciles `./deploy` into namespace `nextkube-system`.
6. **`kustomization.yaml`** — Kustomize bundle to apply all Flux resources with `kubectl apply -k deploy/flux`.

## Setup Steps

### 1. Create Git Write-Back Auth Secret
`ImageUpdateAutomation` requires write credentials to push image-tag commits back to GitHub. Create a Secret in `nextkube-system` (or your Flux namespace such as `kommander-flux` / `flux-system`):

```bash
kubectl -n nextkube-system create secret generic nextkube-git-auth \
  --from-literal=username=x-access-token \
  --from-literal=password=<YOUR_GITHUB_PAT>
```

Then uncomment `spec.secretRef` in `gitrepository.yaml` (and add a `ghcr-pull-secret` if `ghcr.io/su-mangale/nextkube` is private).

### 2. Add the Flux ImagePolicy Marker to Your Deployment YAML
Place your NextKube Deployment YAML inside `./deploy/` (or update the path in `flux-kustomization.yaml` & `imageupdateautomation.yaml`) and annotate the container `image:` line with the Flux setter marker:

```yaml
spec:
  template:
    spec:
      serviceAccountName: nextkube
      containers:
        - name: nextkube
          image: ghcr.io/su-mangale/nextkube:latest # {"$imagepolicy": "nextkube-system:nextkube"}
```

> **Note:** If you apply these manifests in `kommander-flux` or `flux-system` instead of `nextkube-system`, update `metadata.namespace` across these files and update the marker comment to match (`# {"$imagepolicy": "<namespace>:nextkube"}`). Also ensure your RBAC `role/clusterrole` allows Flux controllers in that namespace, or place them directly in `kommander-flux` / `flux-system`.

### 3. Apply to Cluster

```bash
kubectl apply -k deploy/flux
```
