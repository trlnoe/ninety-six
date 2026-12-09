"""Text rules of the lesson gate and the web inflections; no local data needed."""

from __future__ import annotations

from pipeline.lib.inflect import inflections
from pipeline.lib.lesson_quality import text_mentions


def test_mentions_clitic_and_hyphen_parts() -> None:
    assert text_mentions("That's Jake's book.", {"'s"})
    assert text_mentions("It's a non-stop flight.", {"non"})
    assert text_mentions("No-one came.", {"no-one"})
    assert not text_mentions("Let us go.", {"'s"})


def test_character_name_boy_does_not_count_as_the_word() -> None:
    assert not text_mentions("Boy, you're open! Shoot!", {"boy"}, {"Boy"})
    assert not text_mentions("That's Boy's book.", {"boy"}, {"Boy"})
    assert text_mentions("Oh boy, Boy ate it all.", {"boy"}, {"Boy"})
    assert text_mentions("When I was a little boy.", {"boy"}, {"Boy"})


def test_inflections_cover_irregular_and_regular_forms() -> None:
    assert {"ate", "eaten", "eats", "eating"} <= set(inflections("eat", "v", 1))
    assert {"stopped", "stopping"} <= set(inflections("stop", "v", 1))
    assert {"rebuilt"} <= set(inflections("rebuild", "v", 2))
    assert {"children"} <= set(inflections("child", "n", 1))
    assert {"cities"} <= set(inflections("city", "n", 2))
    assert {"better", "best"} <= set(inflections("good", "j", 1))
    assert {"happier", "happiest"} <= set(inflections("happy", "j", 2))
    assert inflections("beautiful", "j", 3) == ["beautiful"]
