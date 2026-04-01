# Pathbagger

Pathbagger lets you run a primary async call and a bag of shadow calls in parallel while leaving the caller's return value unchanged.

When the dev server is running, bagged ensembles are written to a local JSONL event log and shown in a small React inspector. When the dev server is not running, `@bag(...)` behaves like normal pass-through app code.

## Local Workflow

1. Install Python dependencies.
2. Start the dev server:

```bash
python3 dev_server.py
```

3. In a second terminal, start the React UI:

```bash
cd ui
npm install
npm run dev
```

4. Run Python code that uses `@bag(...)`, for example:

```bash
python3 main.py
```

5. Open the UI and inspect the emitted ensembles.

## Dev Files

The dev server writes local state into `.pathbagger/`:

- `dev-server.json`: heartbeat file used to activate bagging
- `events.jsonl`: append-only ensemble updates for the UI/backend

## Notes

- The sample UI expects the backend API at `http://127.0.0.1:8787`.
- You can override the dev state directory with `PATHBAGGER_DEV_DIR`.
- You can override the heartbeat TTL with `PATHBAGGER_HEARTBEAT_TTL_SECONDS`.
