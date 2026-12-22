# CI: publish the website again

## Problem

Since 8.20.0, every push to master fails the job `build (18.x)` in the step "update website", and ajv.js.org is
not updated: the last gh-pages commit is 5f4e9869 of 24 April 2026.

- 0fba0b8e (8.20.0): the step exits with 128, the exit code of `git clone` in `scripts/publish-site`, which used
  `GH_TOKEN_PUBLIC`.
- f177fe32: `scripts/publish-site` and `scripts/get-contributors.js` read `GITHUB_TOKEN`, which the step's env
  does not set. The contributors request is sent with `token undefined`, and `contributors.push(...list)` throws
  on the error object: exit 1.

## Change

`.github/workflows/build.yml`:

- job `build`: the step "update website" is removed; the other steps are unchanged.
- job `website`, new:

| Field | Value |
|---|---|
| if | push event in ajv-validator/ajv |
| permissions | contents: write |
| Node.js | 18.x, as the removed step |
| env | GITHUB_TOKEN, GIT_USER_EMAIL, GIT_USER_NAME |
| steps | checkout, setup-node, npm install, scripts/publish-site |

```mermaid
flowchart LR
  push[push to master] --> build[build: Node 18, 20, 22, 24]
  push --> website[website: Node 18]
  pr[pull request] --> build
  website --> pages[gh-pages]
```
