"""What the writer and the fact reviewer get to read (app/articles/research.py): long German
documents must give up the passages that the English plan cites. No network, no AI."""

from __future__ import annotations

import re

from app.articles import research
from app.articles.produce import Run
from app.content import fetch
from app.db import SessionLocal, utcnow
from app.models import ART_NEEDS_ATTENTION
from scripts import articles as cli
from tests.articles_helpers import SPOUSE, imported, load

FILLER = "\n".join(f"Allgemeiner Hinweis Nummer {i} zum Ablauf im Kanton." * 6 for i in range(700))
TOC = "12.1 Publikation 5 12.2 Ablauf 6 12.3 Antrag 7 12.4 Abstimmung 8 13.1 Frist 9 13.2 Form 10"
RULE = "12.4.5 In der Regel offene Abstimmung. Ein Viertel kann eine geheime Abstimmung verlangen."


def test_references_come_from_must_cover():
    plan = {"must_cover": ["Open vote [handbook sections 12.4; BüG art. 18 para. 1]",
                           "Permits [SEM Handbuch 311/2]", "CHF 1,500 on 1 September 2023"]}  # fmt: skip
    found = [p.pattern for p in research.reference_patterns(plan)]
    assert len(found) == 3
    joined = " ".join(found)
    assert r"12\.4" in joined and "18" in joined and "311/2" in joined
    art = next(p for p in research.reference_patterns(plan) if "art" in p.pattern)
    assert art.search("Art. 18 Kantonale Aufenthaltsdauer") and not art.search("Art. 181")
    two = research.reference_patterns({"must_cover": ["[Law No. 5901, art. 24 and 44]"]})
    assert two[0].search("Article 24") and two[1].search("ARTICLE 44")


def test_cited_section_is_found_in_a_long_document():
    plan = {"must_cover": ["A quarter can demand a secret ballot [handbook section 12.4]"]}
    text = "\n".join([TOC, FILLER, RULE, FILLER])
    source = {"url": "https://x", "title": "Handbuch", "ok": True, "text": text}
    assert RULE not in research.excerpts([source], "secret ballot", 20_000)[0]["text"]
    got = research.excerpts([source], "secret ballot", 20_000, research.reference_patterns(plan))
    assert RULE in got[0]["text"] and len(got[0]["text"]) <= 20_000
    source["find"] = ["geheime abstimmung"]
    assert RULE in research.excerpts([source], "x", 20_000)[0]["text"]


def test_one_pattern_never_uses_up_the_room():
    text = "\n".join(["Start"] + ["Frist " * 200] * 60 + ["Ziel erreicht"])
    got = fetch.excerpt(text, "", 12_000, [re.compile("Frist"), re.compile("Ziel")])
    assert "Ziel erreicht" in got and len(got) <= 12_000


async def test_replan_reads_the_sources_again(pipeline, monkeypatch):
    await imported()
    async with SessionLocal() as db:
        a = await cli._get(db, SPOUSE)
        a.status = ART_NEEDS_ATTENTION
        a.plan = {**a.plan, "brief": "an old brief"}
        a.sources_read = [{"url": "https://old", "title": "old", "ok": True, "text": "x"}]
        await db.commit()
    assert await cli.main(["produce", SPOUSE, "--replan"]) == 1  # needs --force
    assert await cli.main(["produce", SPOUSE, "--force", "--replan"]) == 0
    a = await load()
    assert a.plan["brief"] != "an old brief"
    assert all(s["url"] != "https://old" for s in a.sources_read)


async def test_needs_attention_names_the_unreadable_sources(pipeline, monkeypatch):
    async def one_dead(plan, now):
        out = [{"url": s["url"], "title": s["title"], "ok": True, "error": None, "text": "x" * 300}
               for s in plan["sources"]]  # fmt: skip
        return [*out, {"url": "https://d", "title": "SEM handbook", "ok": False,
                       "error": "HTTP 404", "text": ""}]  # fmt: skip

    async def fail(self, feedback):
        from app.articles.produce import ProductionStop

        raise ProductionStop("stopped")

    monkeypatch.setattr("app.articles.research.fetch_sources", one_dead)
    monkeypatch.setattr(Run, "english", fail)
    await imported()
    async with SessionLocal() as db:
        from app.articles import workflow

        await workflow.run_production(db, await cli._get(db, SPOUSE), utcnow())
    assert "SEM handbook (HTTP 404)" in (await load()).last_error
