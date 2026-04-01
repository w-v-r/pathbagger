import argparse
import json
import mimetypes
import os
import signal
import threading
import time
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from pathbagger import clear_dev_events, get_event_log_path, get_heartbeat_path


def _read_json_lines(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []

    events: list[dict[str, Any]] = []

    with path.open("r", encoding="utf-8") as event_file:
        for line in event_file:
            line = line.strip()

            if not line:
                continue

            try:
                events.append(json.loads(line))
            except json.JSONDecodeError:
                continue

    return events


class EnsembleStore:
    def __init__(self, event_log_path: Path) -> None:
        self.event_log_path = event_log_path
        self._lock = threading.Lock()
        self._ensembles_by_id: dict[str, dict[str, Any]] = {}
        self._read_offset = 0

    def snapshot(self) -> list[dict[str, Any]]:
        with self._lock:
            self._refresh()
            ensembles = list(self._ensembles_by_id.values())

        ensembles.sort(key=lambda ensemble: ensemble.get("created_at", 0), reverse=True)
        return ensembles

    def get(self, bag_id: str) -> dict[str, Any] | None:
        with self._lock:
            self._refresh()
            return self._ensembles_by_id.get(bag_id)

    def _refresh(self) -> None:
        if not self.event_log_path.exists():
            self._ensembles_by_id = {}
            self._read_offset = 0
            return

        current_size = self.event_log_path.stat().st_size

        if current_size < self._read_offset:
            self._ensembles_by_id = {}
            self._read_offset = 0

        with self.event_log_path.open("r", encoding="utf-8") as event_file:
            event_file.seek(self._read_offset)

            for raw_line in event_file:
                line = raw_line.strip()

                if not line:
                    continue

                try:
                    payload = json.loads(line)
                except json.JSONDecodeError:
                    continue

                ensemble = payload.get("ensemble")

                if payload.get("event") != "ensemble_updated" or not isinstance(ensemble, dict):
                    continue

                bag_id = ensemble.get("bag_id")

                if not isinstance(bag_id, str):
                    continue

                self._ensembles_by_id[bag_id] = ensemble

            self._read_offset = event_file.tell()


class HeartbeatWriter:
    def __init__(self, heartbeat_path: Path, host: str, port: int, interval_seconds: float) -> None:
        self.heartbeat_path = heartbeat_path
        self.host = host
        self.port = port
        self.interval_seconds = interval_seconds
        self.started_at = time.time()
        self._stop_event = threading.Event()
        self._thread = threading.Thread(target=self._run, daemon=True)

    def start(self) -> None:
        self.heartbeat_path.parent.mkdir(parents=True, exist_ok=True)
        self._write_status()
        self._thread.start()

    def stop(self) -> None:
        self._stop_event.set()
        self._thread.join(timeout=1)

        if self.heartbeat_path.exists():
            self.heartbeat_path.unlink(missing_ok=True)

    def _run(self) -> None:
        while not self._stop_event.wait(self.interval_seconds):
            self._write_status()

    def _write_status(self) -> None:
        payload = {
            "status": "running",
            "pid": os.getpid(),
            "host": self.host,
            "port": self.port,
            "started_at": self.started_at,
            "updated_at": time.time(),
        }
        self.heartbeat_path.write_text(json.dumps(payload), encoding="utf-8")


class PathbaggerRequestHandler(BaseHTTPRequestHandler):
    server: "PathbaggerHTTPServer"

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(HTTPStatus.NO_CONTENT)
        self._write_common_headers("application/json")
        self.end_headers()

    def do_GET(self) -> None:  # noqa: N802
        parsed_url = urlparse(self.path)

        if parsed_url.path == "/api/health":
            self._write_json(
                {
                    "ok": True,
                    "heartbeat_path": str(self.server.heartbeat_path),
                    "event_log_path": str(self.server.event_log_path),
                }
            )
            return

        if parsed_url.path == "/api/ensembles":
            self._write_json({"ensembles": self.server.ensemble_store.snapshot()})
            return

        if parsed_url.path.startswith("/api/ensembles/"):
            bag_id = parsed_url.path.removeprefix("/api/ensembles/")
            ensemble = self.server.ensemble_store.get(bag_id)

            if ensemble is None:
                self._write_json({"error": "Ensemble not found."}, status=HTTPStatus.NOT_FOUND)
                return

            self._write_json({"ensemble": ensemble})
            return

        self._write_ui_fallback()

    def log_message(self, format: str, *args: Any) -> None:
        return

    def _write_ui_fallback(self) -> None:
        dist_dir = self.server.dist_dir

        if dist_dir is None or not dist_dir.exists():
            self._write_json(
                {
                    "message": "Pathbagger dev server is running.",
                    "ui": "Start the React app in ui/ for the inspector.",
                }
            )
            return

        requested_path = urlparse(self.path).path
        asset_path = dist_dir / requested_path.lstrip("/")

        if requested_path == "/" or requested_path == "":
            asset_path = dist_dir / "index.html"

        if asset_path.is_file():
            content_type, _ = mimetypes.guess_type(asset_path.name)
            self.send_response(HTTPStatus.OK)
            self._write_common_headers(content_type or "application/octet-stream")
            self.end_headers()
            self.wfile.write(asset_path.read_bytes())
            return

        index_path = dist_dir / "index.html"

        if index_path.exists():
            self.send_response(HTTPStatus.OK)
            self._write_common_headers("text/html")
            self.end_headers()
            self.wfile.write(index_path.read_bytes())
            return

        self._write_json({"error": "UI build not found."}, status=HTTPStatus.NOT_FOUND)

    def _write_json(self, payload: dict[str, Any], status: HTTPStatus = HTTPStatus.OK) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self._write_common_headers("application/json")
        self.end_headers()
        self.wfile.write(body)

    def _write_common_headers(self, content_type: str) -> None:
        self.send_header("Content-Type", f"{content_type}; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")


class PathbaggerHTTPServer(ThreadingHTTPServer):
    def __init__(
        self,
        server_address: tuple[str, int],
        request_handler_class: type[BaseHTTPRequestHandler],
        *,
        ensemble_store: EnsembleStore,
        heartbeat_path: Path,
        event_log_path: Path,
        dist_dir: Path | None,
    ) -> None:
        super().__init__(server_address, request_handler_class)
        self.ensemble_store = ensemble_store
        self.heartbeat_path = heartbeat_path
        self.event_log_path = event_log_path
        self.dist_dir = dist_dir


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Run the Pathbagger dev server.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", default=8787, type=int)
    parser.add_argument("--heartbeat-interval", default=1.0, type=float)
    parser.add_argument("--preserve-events", action="store_true")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    heartbeat_path = get_heartbeat_path()
    event_log_path = get_event_log_path()
    dist_dir = Path(__file__).resolve().parent / "ui" / "dist"

    heartbeat_writer = HeartbeatWriter(
        heartbeat_path=heartbeat_path,
        host=args.host,
        port=args.port,
        interval_seconds=args.heartbeat_interval,
    )

    if not args.preserve_events:
        clear_dev_events()

    ensemble_store = EnsembleStore(event_log_path)
    http_server = PathbaggerHTTPServer(
        (args.host, args.port),
        PathbaggerRequestHandler,
        ensemble_store=ensemble_store,
        heartbeat_path=heartbeat_path,
        event_log_path=event_log_path,
        dist_dir=dist_dir if dist_dir.exists() else None,
    )

    def handle_shutdown(*_: Any) -> None:
        heartbeat_writer.stop()
        http_server.shutdown()

    signal.signal(signal.SIGINT, handle_shutdown)
    signal.signal(signal.SIGTERM, handle_shutdown)

    heartbeat_writer.start()

    print(f"Pathbagger dev server running at http://{args.host}:{args.port}")
    print(f"Heartbeat file: {heartbeat_path}")
    print(f"Event log: {event_log_path}")

    try:
        http_server.serve_forever()
    finally:
        heartbeat_writer.stop()
        http_server.server_close()


if __name__ == "__main__":
    main()
