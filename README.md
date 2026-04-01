# Pathbagger

Pathbagger lets you run a primary async call and a bag of shadow calls in parallel while leaving the caller's return value unchanged.

When the dev server is running, bagged ensembles are written to a local JSONL event log and shown in a small React inspector. When the dev server is not running, `@bag(...)` behaves like normal pass-through app code.

## Local Workflow

1. Install Python dependencies.
2. Start the backend and UI together:

```bash
uv run pathbagger dev
```

3. In another terminal, run Python code that uses `@bag(...)`, for example:

```bash
python3 main.py
```

4. Open the UI and inspect the emitted ensembles.

## Commands

Start the full local dev experience:

```bash
uv run pathbagger dev
```

Start only the backend server:

```bash
uv run pathbagger server
```

Useful flags:

```bash
uv run pathbagger dev --backend-port 8787 --ui-port 5173
uv run pathbagger dev --preserve-events
uv run pathbagger dev --skip-ui-install
```

## Dev Files

The dev server writes local state into `.pathbagger/`:

- `dev-server.json`: heartbeat file used to activate bagging
- `events.jsonl`: append-only ensemble updates for the UI/backend

## Notes

- The sample UI expects the backend API at `http://127.0.0.1:8787`.
- You can override the dev state directory with `PATHBAGGER_DEV_DIR`.
- You can override the heartbeat TTL with `PATHBAGGER_HEARTBEAT_TTL_SECONDS`.
- `pathbagger dev` starts the backend first and then launches the React UI with the correct API URL.
