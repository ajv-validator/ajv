# Security contact

## Problem

Ajv names the Tidelift security contact in four places, and the repository has no SECURITY.md. Tidelift's lifter program is ending, and Tidelift asks maintainers to move vulnerability reporting to GitHub's private vulnerability reporting, which is enabled for ajv-validator/ajv.

## Change

| File | Change |
|---|---|
| SECURITY.md | new: report through "Report a vulnerability" on the Security tab |
| README.md | "Security contact": the same |
| docs/security.md | "Security contact": the same |
| CONTRIBUTING.md | "Security vulnerabilities": the same |
| .github/ISSUE_TEMPLATE.md | the link of the security line |

```mermaid
flowchart LR
  R[Reporter] -->|before| T[Tidelift] --> M[Maintainers]
  R -->|after| G["Report a vulnerability<br>(private advisory)"] --> M
```
