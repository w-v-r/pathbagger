import asyncio
import inspect
import json
import os
import time
import uuid
from dataclasses import dataclass, field
from functools import wraps
from pathlib import Path
from threading import Lock
from typing import Any, Awaitable, Callable, Generic, ParamSpec, TypeVar, cast

P = ParamSpec("P")
T = TypeVar("T")

_MODULE_DIR = Path(__file__).resolve().parent
_DEFAULT_DEV_DIR = _MODULE_DIR / ".pathbagger"
_HEARTBEAT_FILENAME = "dev-server.json"
_EVENT_LOG_FILENAME = "events.jsonl"
_HEARTBEAT_TTL_SECONDS = float(os.environ.get("PATHBAGGER_HEARTBEAT_TTL_SECONDS", "5"))
_EVENT_LOG_LOCK = Lock()


@dataclass(slots=True)
class BagResult(Generic[T]):
    index: int
    is_primary: bool
    ok: bool
    duration_ms: float
    value: T | None = None
    error: str | None = None
    exception_type: str | None = None


@dataclass(slots=True)
class BagEnsemble(Generic[T]):
    bag_id: str
    function_name: str
    total_attempts: int
    created_at: float
    started_at: float
    results: list[BagResult[T]] = field(default_factory=list)
    primary_completed_at: float | None = None
    completed_at: float | None = None

    @property
    def is_complete(self) -> bool:
        return self.completed_at is not None


@dataclass(slots=True)
class _BagExecutionResult(Generic[T]):
    index: int
    is_primary: bool
    ok: bool
    started_at: float
    finished_at: float
    duration_ms: float
    value: T | None = None
    error: str | None = None
    exception_type: str | None = None
    exception: BaseException | None = None


_ENSEMBLE_LOG: list[BagEnsemble[Any]] = []
_ACTIVE_BACKGROUND_TASKS: set[asyncio.Task[_BagExecutionResult[Any]]] = set()


def get_dev_state_dir() -> Path:
    configured_path = os.environ.get("PATHBAGGER_DEV_DIR")

    if not configured_path:
        return _DEFAULT_DEV_DIR

    return Path(configured_path).expanduser().resolve()


def get_heartbeat_path() -> Path:
    return get_dev_state_dir() / _HEARTBEAT_FILENAME


def get_event_log_path() -> Path:
    return get_dev_state_dir() / _EVENT_LOG_FILENAME


def _ensure_dev_state_dir() -> None:
    get_dev_state_dir().mkdir(parents=True, exist_ok=True)


def _resolve_function_name(target: str | Callable[..., Any]) -> str:
    if isinstance(target, str):
        return target

    return getattr(target, "__qualname__", getattr(target, "__name__", str(target)))


def _make_json_safe(value: Any) -> Any:
    if value is None or isinstance(value, (bool, int, float, str)):
        return value

    if isinstance(value, dict):
        return {str(key): _make_json_safe(item) for key, item in value.items()}

    if isinstance(value, (list, tuple, set)):
        return [_make_json_safe(item) for item in value]

    return str(value)


def serialize_bag_result(result: BagResult[Any]) -> dict[str, Any]:
    return {
        "index": result.index,
        "is_primary": result.is_primary,
        "ok": result.ok,
        "duration_ms": result.duration_ms,
        "value": _make_json_safe(result.value),
        "error": result.error,
        "exception_type": result.exception_type,
    }


def serialize_bag_ensemble(ensemble: BagEnsemble[Any]) -> dict[str, Any]:
    return {
        "bag_id": ensemble.bag_id,
        "function_name": ensemble.function_name,
        "total_attempts": ensemble.total_attempts,
        "created_at": ensemble.created_at,
        "started_at": ensemble.started_at,
        "primary_completed_at": ensemble.primary_completed_at,
        "completed_at": ensemble.completed_at,
        "is_complete": ensemble.is_complete,
        "results": [serialize_bag_result(result) for result in ensemble.results],
    }


def read_dev_server_status() -> dict[str, Any] | None:
    heartbeat_path = get_heartbeat_path()

    if not heartbeat_path.exists():
        return None

    try:
        return cast(dict[str, Any], json.loads(heartbeat_path.read_text()))
    except (OSError, json.JSONDecodeError):
        return None


def is_dev_server_active() -> bool:
    status = read_dev_server_status()

    if status is None:
        return False

    updated_at = status.get("updated_at")

    if not isinstance(updated_at, (int, float)):
        return False

    return (time.time() - float(updated_at)) <= _HEARTBEAT_TTL_SECONDS


def clear_dev_events() -> None:
    event_log_path = get_event_log_path()

    if event_log_path.exists():
        event_log_path.unlink()


def _append_dev_event(payload: dict[str, Any]) -> None:
    _ensure_dev_state_dir()
    event_log_path = get_event_log_path()

    with _EVENT_LOG_LOCK:
        with event_log_path.open("a", encoding="utf-8") as event_log:
            event_log.write(json.dumps(payload))
            event_log.write("\n")


def _emit_ensemble_update(ensemble: BagEnsemble[Any]) -> None:
    if not is_dev_server_active():
        return

    _append_dev_event(
        {
            "event": "ensemble_updated",
            "emitted_at": time.time(),
            "ensemble": serialize_bag_ensemble(ensemble),
        }
    )


def _record_result(ensemble: BagEnsemble[Any], result: _BagExecutionResult[Any]) -> None:
    ensemble.results.append(
        BagResult(
            index=result.index,
            is_primary=result.is_primary,
            ok=result.ok,
            duration_ms=result.duration_ms,
            value=result.value,
            error=result.error,
            exception_type=result.exception_type,
        )
    )
    ensemble.results.sort(key=lambda bag_result: bag_result.index)

    if result.is_primary:
        ensemble.primary_completed_at = result.finished_at

    if len(ensemble.results) == ensemble.total_attempts:
        ensemble.completed_at = time.perf_counter()

    _emit_ensemble_update(ensemble)


def _track_background_task(task: asyncio.Task[_BagExecutionResult[Any]]) -> None:
    _ACTIVE_BACKGROUND_TASKS.add(task)

    def handle_done(done_task: asyncio.Task[_BagExecutionResult[Any]]) -> None:
        _ACTIVE_BACKGROUND_TASKS.discard(done_task)

        try:
            done_task.result()
        except Exception:
            # Shadow failures are captured in the trace and should never escape.
            pass

    task.add_done_callback(handle_done)


async def _run_attempt(
    func: Callable[P, Awaitable[T]],
    args: P.args,
    kwargs: P.kwargs,
    *,
    index: int,
    is_primary: bool,
) -> _BagExecutionResult[T]:
    started_at = time.perf_counter()

    try:
        value = await func(*args, **kwargs)
    except Exception as exc:
        finished_at = time.perf_counter()
        return _BagExecutionResult(
            index=index,
            is_primary=is_primary,
            ok=False,
            started_at=started_at,
            finished_at=finished_at,
            duration_ms=(finished_at - started_at) * 1000,
            error=str(exc),
            exception_type=type(exc).__name__,
            exception=exc,
        )

    finished_at = time.perf_counter()
    return _BagExecutionResult(
        index=index,
        is_primary=is_primary,
        ok=True,
        started_at=started_at,
        finished_at=finished_at,
        duration_ms=(finished_at - started_at) * 1000,
        value=value,
    )


def list_ensembles(target: str | Callable[..., Any] | None = None) -> list[BagEnsemble[Any]]:
    if target is None:
        return list(_ENSEMBLE_LOG)

    function_name = _resolve_function_name(target)
    return [ensemble for ensemble in _ENSEMBLE_LOG if ensemble.function_name == function_name]


def get_latest_ensemble(target: str | Callable[..., Any]) -> BagEnsemble[Any] | None:
    matches = list_ensembles(target)

    if not matches:
        return None

    return matches[-1]


def clear_ensembles() -> None:
    _ENSEMBLE_LOG.clear()


async def wait_for_bag_tasks() -> None:
    if not _ACTIVE_BACKGROUND_TASKS:
        return

    await asyncio.gather(*tuple(_ACTIVE_BACKGROUND_TASKS), return_exceptions=True)


def list_traces(target: str | Callable[..., Any] | None = None) -> list[BagEnsemble[Any]]:
    return list_ensembles(target)


def get_latest_trace(target: str | Callable[..., Any]) -> BagEnsemble[Any] | None:
    return get_latest_ensemble(target)


def clear_traces() -> None:
    clear_ensembles()


def bag(n: int) -> Callable[[Callable[P, Awaitable[T]]], Callable[P, Awaitable[T]]]:
    if n < 1:
        raise ValueError("n must be at least 1")

    def decorator(func: Callable[P, Awaitable[T]]) -> Callable[P, Awaitable[T]]:
        if not inspect.iscoroutinefunction(func):
            raise TypeError("bag can only wrap async functions")

        @wraps(func)
        async def wrapper(*args: P.args, **kwargs: P.kwargs) -> T:
            if not is_dev_server_active():
                return await func(*args, **kwargs)

            ensemble: BagEnsemble[T] = BagEnsemble(
                bag_id=str(uuid.uuid4()),
                function_name=func.__qualname__,
                total_attempts=n,
                created_at=time.time(),
                started_at=time.perf_counter(),
            )
            _ENSEMBLE_LOG.append(ensemble)

            primary_task = asyncio.create_task(
                _run_attempt(func, args, kwargs, index=0, is_primary=True)
            )
            shadow_tasks = [
                asyncio.create_task(_run_attempt(func, args, kwargs, index=index, is_primary=False))
                for index in range(1, n)
            ]

            for task in shadow_tasks:
                _track_background_task(task)

            primary_result = await primary_task
            _record_result(ensemble, primary_result)

            for task in shadow_tasks:
                def handle_shadow_result(
                    done_task: asyncio.Task[_BagExecutionResult[T]],
                    *,
                    current_ensemble: BagEnsemble[T] = ensemble,
                ) -> None:
                    try:
                        result = done_task.result()
                    except Exception:
                        return

                    _record_result(current_ensemble, result)

                task.add_done_callback(handle_shadow_result)

            if primary_result.ok:
                return cast(T, primary_result.value)

            raise cast(BaseException, primary_result.exception)

        return wrapper

    return decorator