# Tasks and Issues

## 2026-04-12

### Vite `npm audit` vulnerability

- Severity: High
- Package: `vite`
- Affected version in `ui/`: `8.0.1`
- Reported issue: `npm audit` flags multiple advisories affecting `vite` versions `8.0.0` through `8.0.4`, including `server.fs.deny` bypass, arbitrary file read via the dev server WebSocket, and path traversal in optimized dependency `.map` handling.
- Suggested follow-up: upgrade `vite` in `ui/` to a patched version newer than `8.0.4` and verify the UI still builds successfully.
