import asyncio
import inspect
from dataclasses import dataclass
from functools import wraps
from typing import Awaitable, Callable, Generic, ParamSpec, TypeVar

P = ParamSpec("P")
T = TypeVar("T")


@dataclass(slots=True)
class BagResult(Generic[T]):
    index: int
    ok: bool
    value: T | None = None
    error: str | None = None
    exception_type: str | None = None


def bag(n: int) -> Callable[[Callable[P, Awaitable[T]]], Callable[P, Awaitable[list[BagResult[T]]]]]:
    if n < 1:
        raise ValueError("n must be at least 1")

    def decorator(func: Callable[P, Awaitable[T]]) -> Callable[P, Awaitable[list[BagResult[T]]]]:
        if not inspect.iscoroutinefunction(func):
            raise TypeError("bag can only wrap async functions")

        @wraps(func)
        async def wrapper(*args: P.args, **kwargs: P.kwargs) -> list[BagResult[T]]:
            tasks = [func(*args, **kwargs) for _ in range(n)]
            results = await asyncio.gather(*tasks, return_exceptions=True)

            bagged_results: list[BagResult[T]] = []

            for index, result in enumerate(results):
                if isinstance(result, Exception):
                    bagged_results.append(
                        BagResult(
                            index=index,
                            ok=False,
                            error=str(result),
                            exception_type=type(result).__name__,
                        )
                    )
                    continue

                bagged_results.append(BagResult(index=index, ok=True, value=result))

            return bagged_results

        return wrapper

    return decorator