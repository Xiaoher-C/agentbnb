"""Tests for the plugin entry point ``agentbnb_plugin.register``.

The exact Hermes plugin-context API is not available offline, so
``register`` probes several known ``ctx`` shapes. These tests exercise each
probe path with a fake context plus the graceful no-op fallback.
"""

from __future__ import annotations

from typing import Any

import pytest

from agentbnb_plugin import REGISTERED_COMMANDS, register
from agentbnb_plugin.commands import cmd_publish, cmd_settle, cmd_status


def test_registered_commands_cover_the_three_cli_commands() -> None:
    names = [name for name, _handler, _help in REGISTERED_COMMANDS]
    assert names == ["agentbnb publish", "agentbnb status", "agentbnb settle"]
    handlers = {name: handler for name, handler, _help in REGISTERED_COMMANDS}
    assert handlers["agentbnb publish"] is cmd_publish
    assert handlers["agentbnb status"] is cmd_status
    assert handlers["agentbnb settle"] is cmd_settle
    # Every command carries non-empty help text.
    assert all(help_text for _name, _handler, help_text in REGISTERED_COMMANDS)


class _RegisterCommandCtx:
    """Fake ctx exposing ``register_command(name, handler, help=...)``."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, Any, str]] = []

    def register_command(self, name: str, handler: Any, *, help: str) -> None:
        self.calls.append((name, handler, help))


class _AddCommandCtx:
    """Fake ctx exposing the ``add_command`` alias."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, Any, str]] = []

    def add_command(self, name: str, handler: Any, *, help: str) -> None:
        self.calls.append((name, handler, help))


class _MappingCtx:
    """Fake ctx exposing a dict-like ``commands`` attribute."""

    def __init__(self) -> None:
        self.commands: dict[str, Any] = {}


class _NoHookCtx:
    """Fake ctx with none of the known registration hooks."""


def test_register_via_register_command_wires_all_commands() -> None:
    ctx = _RegisterCommandCtx()
    count = register(ctx)
    assert count == len(REGISTERED_COMMANDS)
    assert [name for name, _h, _help in ctx.calls] == [
        "agentbnb publish",
        "agentbnb status",
        "agentbnb settle",
    ]
    # Help text is forwarded as a keyword.
    assert all(help_text for _name, _h, help_text in ctx.calls)
    # The real handlers are passed through unchanged.
    assert ctx.calls[0][1] is cmd_publish


def test_register_via_add_command_alias() -> None:
    ctx = _AddCommandCtx()
    count = register(ctx)
    assert count == len(REGISTERED_COMMANDS)
    assert ctx.calls[2][0] == "agentbnb settle"
    assert ctx.calls[2][1] is cmd_settle


def test_register_via_commands_mapping() -> None:
    ctx = _MappingCtx()
    count = register(ctx)
    assert count == len(REGISTERED_COMMANDS)
    assert set(ctx.commands.keys()) == {
        "agentbnb publish",
        "agentbnb status",
        "agentbnb settle",
    }
    assert ctx.commands["agentbnb status"] is cmd_status


def test_register_returns_zero_when_ctx_has_no_known_hook() -> None:
    ctx = _NoHookCtx()
    assert register(ctx) == 0


def test_register_prefers_register_command_over_mapping() -> None:
    """A ctx with both a method and a mapping should use the method."""

    class _BothCtx:
        def __init__(self) -> None:
            self.calls: list[str] = []
            self.commands: dict[str, Any] = {}

        def register_command(self, name: str, handler: Any, *, help: str) -> None:
            self.calls.append(name)

    ctx = _BothCtx()
    register(ctx)
    assert len(ctx.calls) == len(REGISTERED_COMMANDS)
    assert ctx.commands == {}  # mapping untouched


def test_register_is_resilient_to_one_failing_command() -> None:
    """A single registration failure must not abort the rest."""

    class _FlakyCtx:
        def __init__(self) -> None:
            self.registered: list[str] = []

        def register_command(self, name: str, handler: Any, *, help: str) -> None:
            if name == "agentbnb status":
                raise RuntimeError("boom")
            self.registered.append(name)

    ctx = _FlakyCtx()
    count = register(ctx)
    # 3 total, 1 failed → 2 registered.
    assert count == len(REGISTERED_COMMANDS) - 1
    assert ctx.registered == ["agentbnb publish", "agentbnb settle"]


@pytest.mark.parametrize("ctx_factory", [_RegisterCommandCtx, _AddCommandCtx, _MappingCtx])
def test_register_is_idempotent_count(ctx_factory: Any) -> None:
    """Calling register twice on a fresh ctx each time yields the full count."""
    assert register(ctx_factory()) == len(REGISTERED_COMMANDS)
    assert register(ctx_factory()) == len(REGISTERED_COMMANDS)
