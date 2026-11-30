# GitHub Pages deployment

In repository Settings → Pages → Build and deployment select **GitHub Actions**.
The `Deploy VisionLab to GitHub Pages` workflow runs on pushes to `main` or manually.
It typechecks and tests, restores the model cache, downloads and validates the selected
assets, builds the static shell using the Pages base URL, stages exactly the selected
model manifest, uploads an attempt-specific artifact, deploys it, and verifies the
published URLs. The site remains entirely client-side; no inference service is needed.

## Standard (no additional hosting or credentials)

The default `VISIONLAB_MODEL_PROFILE=standard` installs eight standard detector graphs,
TinyCLIP, EfficientNet, FaceAPI and OCR. To exclude FaceAPI/legacy classification or OCR,
set `VISIONLAB_ENABLE_FACE_MODELS=false` or `VISIONLAB_ENABLE_PHOTO_OCR=false` respectively.
The previous `VISIONLAB_ENABLE_PHOTO_DEEP=true` and `VISIONLAB_ENABLE_PHOTO_RAM=true`
flags remain recognized, but the actual artifact size is checked before upload.
GitHub Pages published sites are limited to 1 GB; the full set cannot fit. Do not commit
model weights to Git or increase the artifact limit to work around this restriction.

## Full catalog (all 10 detectors and 7 photo model packs, 71 files)

Use an S3-compatible public object store (e.g. Cloudflare R2) for the model assets;
GitHub Pages still hosts the web app. This is optional static storage, not a backend.
Use a public HTTPS domain for production. For R2, enable a custom domain for the bucket
and create bucket-scoped Object Read & Write credentials. The public URL must map directly
to the bucket root or a simple prefix in it. The S3 endpoint must be the authenticated
API endpoint, not the public custom domain.

Repository Settings → Secrets and variables → Actions → Variables:

| Name | Example |
| --- | --- |
| `VISIONLAB_MODEL_PROFILE` | `all` |
| `VISIONLAB_MODEL_PUBLIC_URL` | `https://models.example.com/` |
| `VISIONLAB_MODEL_BUCKET` | `visionlab-models` |
| `VISIONLAB_MODEL_S3_ENDPOINT` | `https://ACCOUNT_ID.r2.cloudflarestorage.com` |

Under Actions → Secrets, set `VISIONLAB_MODEL_ACCESS_KEY_ID` and
`VISIONLAB_MODEL_SECRET_ACCESS_KEY`. These are used only in the model publication step,
never in a Vite variable or the browser. The GitHub-hosted Ubuntu runner provides AWS CLI.

Configure the model bucket CORS policy (replace the origin with the Pages/custom domain,
without a repository path):

```json
[
  {
    "AllowedOrigins": ["https://OWNER.github.io"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["Content-Length", "Content-Type", "ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

The workflow verifies all external model bytes and CORS/MIME types before deploying the
app. Each model pack is published under `visionlab/<inventory-sha256>/vision-assets/`;
its manifest is uploaded last. Older deployed apps retain the previous pack until updated.
No old packs are deleted automatically: review storage costs and retention separately.
The detector and OCR entry workers remain same-origin with the site; all other asset
requests use the versioned host and existing verified offline cache. Model files are
loaded on demand by the browser, not bundled into the app shell.

To diagnose failure, inspect the first failing step: `build` (dependencies, upstream URLs,
integrity, size or bucket configuration), `deploy` (Pages settings/permissions), or
`verify-live` (published URL, MIME, CORS or byte integrity). A failed live check is not
rolled back automatically. Review all upstream model and SDK redistribution licenses.
GitHub Pages also has usage/bandwidth limits and restrictions on commercial hosting:
https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits

## Local use

No change to `bun run dev`, `bun run build` or the desktop model profile. For a local
full model installation use `node apps/web/scripts/vision-assets.mjs --all --photos --photo-intelligence --photo-ram`.
`bun run --cwd apps/web build:static` is for CI or a previously prepared asset directory;
it deliberately does not make network downloads.
