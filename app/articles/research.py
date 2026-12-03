"""Research: fetch the plan's seed sources and keep what was readable.

Only the seed sources of the plan entry are used (decision recorded in the runbook): the
planner picks pages that are fetchable as text, and every source the article cites must be
one of the pages read here, so the fact review can check each claim against the same text.
A page counts as read when its text is at least MIN_TEXT_CHARS long. The text kept per page
is capped at PAGE_CHARS; the model gets an excerpt focused on the brief, on the articles and
sections `must_cover` cites, and on the `find` phrases of the source."""

from __future__ import annotations

import re
from datetime import datetime
from typing import Any

from app.content import fetch

PAGE_CHARS = 500_000  # stored per page (a cantonal handbook has 150,000 to 190,000)
EXCERPT_CHARS = 9_000  # sent to the model per page (politics pages)
ARTICLE_EXCERPT_CHARS = 20_000  # the same for articles and canton guides

_REF = re.compile(
    r"(?i:\bart\.?\s*)(?P<art>\d{1,3}[a-z]?(?:\s*(?:and|,)\s*\d{1,3}[a-z]?)*)\b"
    r"|(?<![\d.,/])(?P<sec>\d{1,2}(?:\.\d{1,2})+)(?![\d.]*\d)"
    r"|\b(?P<sem>\d{3}/\d{1,3})\b"
)


async def fetch_sources(plan: dict[str, Any], now: datetime) -> list[dict[str, Any]]:
    seeds = plan.get("sources") or []
    async with fetch.new_client() as client:
        pages = await fetch.gather_limited([fetch.fetch_page(client, s["url"]) for s in seeds], 4)
    out = []
    for seed, page in zip(seeds, pages, strict=True):
        out.append(
            {
                "url": seed["url"],
                "title": seed["title"],
                "fetched_at": now.isoformat(),
                "ok": page.readable,
                "error": None if page.readable else (page.error or "too little readable text"),
                "text": page.text[:PAGE_CHARS] if page.readable else "",
                "find": list(seed.get("find") or []),
            }
        )
    return out


def readable(sources: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [s for s in sources if s.get("ok")]


def read_urls(sources: list[dict[str, Any]]) -> set[str]:
    return {s["url"] for s in readable(sources)}


def focus_of(plan: dict[str, Any]) -> str:
    return " ".join(
        [plan.get("title", ""), plan.get("brief", "")]
        + list(plan.get("must_cover") or [])
        + list(plan.get("outline") or [])
    )


def reference_patterns(plan: dict[str, Any]) -> list[re.Pattern[str]]:
    """The articles and sections that `must_cover` cites ("BüG art. 18", "section 12.4",
    "SEM Handbuch 311/2") as patterns. The plan is English and most sources are German, so
    the words rarely match; the numbers do."""
    out: dict[str, re.Pattern[str]] = {}
    for m in _REF.finditer("\n".join(plan.get("must_cover") or [])):
        if m["art"]:
            for n in re.findall(r"\d+[a-z]?", m["art"]):  # "art. 24 and 44" is two articles
                out.setdefault("a" + n, re.compile(rf"(?i)\bart(?:\.|icle|ikel)?\s*{n}(?!\d)"))
        else:
            ref = m["sec"] or m["sem"]
            out.setdefault(
                ref, re.compile(rf"(?<![\d.]){re.escape(ref)}(?:\.\d{{1,2}})?\.?\s+[A-ZÄÖÜ]")
            )
    return list(out.values())


def unreadable(sources: list[dict[str, Any]]) -> list[str]:
    """One line per plan source that could not be read, for the needs-attention email."""
    return [f"{s['title']} ({s.get('error')})" for s in sources if not s.get("ok")]


def excerpts(
    sources: list[dict[str, Any]],
    focus: str,
    limit: int = EXCERPT_CHARS,
    patterns: list[re.Pattern[str]] | None = None,
) -> list[dict[str, str]]:
    """The readable pages for the model: number, title, URL and a focused excerpt. A source's
    own `find` phrases come before the `patterns` that apply to every page."""
    return [
        {
            "n": str(i),
            "title": s["title"],
            "url": s["url"],
            "text": fetch.excerpt(
                s.get("text", ""),
                focus,
                limit,
                [re.compile(re.escape(f), re.I) for f in s.get("find") or []] + (patterns or []),
            ),
        }
        for i, s in enumerate(readable(sources), 1)
    ]


def public_list(sources: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """The sources without their text (emails, CLI)."""
    return [{k: v for k, v in s.items() if k != "text"} for s in sources]
