import argparse
import os
import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parent
UI_DIR = PROJECT_ROOT / "ui"
DEV_SERVER_FILE = PROJECT_ROOT / "dev_server.py"


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Pathbagger development commands.")
    subparsers = parser.add_subparsers(dest="command", required=True)

    dev_parser = subparsers.add_parser("dev", help="Start the Pathbagger backend and UI together.")
    dev_parser.add_argument("--backend-host", default="127.0.0.1")
    dev_parser.add_argument("--backend-port", default=8787, type=int)
    dev_parser.add_argument("--ui-host", default="127.0.0.1")
    dev_parser.add_argument("--ui-port", default=5173, type=int)
    dev_parser.add_argument("--preserve-events", action="store_true")
    dev_parser.add_argument(
        "--skip-ui-install",
        action="store_true",
        help="Skip automatically running npm install when ui/node_modules is missing.",
    )

    server_parser = subparsers.add_parser("server", help="Start only the Pathbagger backend server.")
    server_parser.add_argument("--host", default="127.0.0.1")
    server_parser.add_argument("--port", default=8787, type=int)
    server_parser.add_argument("--heartbeat-interval", default=1.0, type=float)
    server_parser.add_argument("--preserve-events", action="store_true")

    return parser


def _get_npm_command() -> str:
    npm_command = shutil.which("npm")

    if not npm_command:
        raise RuntimeError("npm is required to start the Pathbagger UI.")

    return npm_command


def _ensure_ui_dependencies(skip_ui_install: bool) -> None:
    if skip_ui_install or (UI_DIR / "node_modules").exists():
        return

    npm_command = _get_npm_command()
    print("Installing UI dependencies...")
    subprocess.run([npm_command, "install"], cwd=UI_DIR, check=True)


def _spawn_process(command: list[str], *, cwd: Path, env: dict[str, str] | None = None) -> subprocess.Popen[bytes]:
    return subprocess.Popen(
        command,
        cwd=cwd,
        env=env,
        start_new_session=True,
    )


def _terminate_process(process: subprocess.Popen[bytes]) -> None:
    if process.poll() is not None:
        return

    try:
        os.killpg(process.pid, signal.SIGTERM)
    except ProcessLookupError:
        return

    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            return


def _run_dev(args: argparse.Namespace) -> int:
    _ensure_ui_dependencies(skip_ui_install=args.skip_ui_install)

    backend_command = [
        sys.executable,
        "-u",
        str(DEV_SERVER_FILE),
        "--host",
        args.backend_host,
        "--port",
        str(args.backend_port),
    ]

    if args.preserve_events:
        backend_command.append("--preserve-events")

    backend_process = _spawn_process(backend_command, cwd=PROJECT_ROOT)

    ui_env = os.environ.copy()
    ui_env["VITE_PATHBAGGER_API_URL"] = f"http://{args.backend_host}:{args.backend_port}"
    npm_command = _get_npm_command()
    ui_command = [
        npm_command,
        "run",
        "dev",
        "--",
        "--host",
        args.ui_host,
        "--port",
        str(args.ui_port),
    ]
    ui_process = _spawn_process(ui_command, cwd=UI_DIR, env=ui_env)

    print(f"Pathbagger backend: http://{args.backend_host}:{args.backend_port}")
    print(f"Pathbagger UI: http://{args.ui_host}:{args.ui_port}")
    print("Press Ctrl-C to stop both processes.")

    processes = [backend_process, ui_process]

    try:
        while True:
            for process, name in ((backend_process, "backend"), (ui_process, "ui")):
                exit_code = process.poll()

                if exit_code is None:
                    continue

                print(f"Pathbagger {name} process exited with code {exit_code}.")
                return exit_code

            time.sleep(0.5)
    except KeyboardInterrupt:
        print("\nStopping Pathbagger dev processes...")
        return 0
    finally:
        for process in processes:
            _terminate_process(process)


def _run_server(args: argparse.Namespace) -> int:
    command = [
        sys.executable,
        "-u",
        str(DEV_SERVER_FILE),
        "--host",
        args.host,
        "--port",
        str(args.port),
        "--heartbeat-interval",
        str(args.heartbeat_interval),
    ]

    if args.preserve_events:
        command.append("--preserve-events")

    completed = subprocess.run(command, cwd=PROJECT_ROOT)
    return completed.returncode


def main() -> int:
    parser = _build_parser()
    args = parser.parse_args()

    if args.command == "dev":
        return _run_dev(args)

    if args.command == "server":
        return _run_server(args)

    parser.error(f"Unsupported command: {args.command}")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
