import os
from functools import lru_cache

import anthropic
from dotenv import load_dotenv
from openai import AsyncOpenAI

from pathbagger import BagResult, bag

load_dotenv()


def require_env_var(name: str) -> str:
    value = os.environ.get(name)

    if not value:
        raise ValueError(f"Missing required environment variable: {name}")

    return value


@lru_cache
def get_anthropic_client() -> anthropic.AsyncAnthropic:
    return anthropic.AsyncAnthropic(api_key=require_env_var("ANTHROPIC_API_KEY"))


@lru_cache
def get_openai_client() -> AsyncOpenAI:
    return AsyncOpenAI(api_key=require_env_var("OPENAI_API_KEY"))


@bag(n=3)
async def get_anthropic_response(prompt: str) -> str:
    client = get_anthropic_client()

    message = await client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=1024,
        messages=[{"role": "user", "content": prompt}],
    )

    text_blocks = [block.text for block in message.content if getattr(block, "type", None) == "text"]

    if not text_blocks:
        raise ValueError("Anthropic response did not contain any text blocks.")

    return "\n".join(text_blocks)


@bag(n=3)
async def get_openai_response(prompt: str) -> str:
    client = get_openai_client()

    completion = await client.chat.completions.create(
        model="gpt-4.1",
        messages=[{"role": "user", "content": prompt}],
    )

    content = completion.choices[0].message.content

    if not content:
        raise ValueError("OpenAI response did not contain any text.")

    return content


def print_bagged_results(provider_name: str, results: list[BagResult[str]]) -> None:
    print(f"--- {provider_name} ---")

    for result in results:
        attempt = result.index + 1

        if result.ok:
            print(f"[attempt {attempt}] success")
            print(result.value)
            print()
            continue

        print(f"[attempt {attempt}] error")
        print(f"{result.exception_type}: {result.error}")
        print()


async def main() -> None:
    prompt = "Say hello in one sentence."

    anthropic_results = await get_anthropic_response(prompt)
    print_bagged_results("Anthropic (Claude)", anthropic_results)

    openai_results = await get_openai_response(prompt)
    print_bagged_results("OpenAI (GPT-4.1)", openai_results)


if __name__ == "__main__":
    import asyncio

    asyncio.run(main())
