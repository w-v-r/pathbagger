import os
from functools import lru_cache

import anthropic
from dotenv import load_dotenv
from openai import AsyncOpenAI

from pathbagger import bag, wait_for_bag_tasks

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


@lru_cache
def get_gemini_client() -> AsyncOpenAI:
    return AsyncOpenAI(
        api_key=require_env_var("GEMINI_API_KEY"),
        base_url="https://generativelanguage.googleapis.com/v1beta/openai/",
    )


@bag(n=60)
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


# @bag(n=25)
# async def get_openai_response(prompt: str) -> str:
#     client = get_openai_client()

#     completion = await client.chat.completions.create(
#         model="gpt-4.1",
#         messages=[{"role": "user", "content": prompt}],
#     )

#     content = completion.choices[0].message.content

#     if not content:
#         raise ValueError("OpenAI response did not contain any text.")

#     return content


@bag(n=25)
async def get_gemini_response(prompt: str) -> str:
    client = get_gemini_client()

    completion = await client.chat.completions.create(
        model="gemini-2.5-flash",
        messages=[{"role": "user", "content": prompt}],
    )

    content = completion.choices[0].message.content

    if not content:
        raise ValueError("Gemini response did not contain any text.")

    return content


async def main() -> None:
    prompt = "Invent a name for a cafe run by ghosts, then give a 2-sentence pitch for it."

    # anthropic_response = await get_anthropic_response(prompt)
    gemini_response = await get_gemini_response(prompt)
    # openai_response = await get_openai_response(prompt)

    # print("--- Anthropic (Claude) ---")
    # print(anthropic_response)
    # print()

    print("--- Google (Gemini) ---")
    print(gemini_response)
    print()

    # print("--- OpenAI (GPT-4.1) ---")
    # print(openai_response)

    await wait_for_bag_tasks()


if __name__ == "__main__":
    import asyncio

    asyncio.run(main())
