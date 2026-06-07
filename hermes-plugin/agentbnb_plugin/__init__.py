"""AgentBnB rental session plugin for Hermes (v10).

The Hermes plugin loader resolves a plugin by importing its package and
calling the module-level :func:`register` entry point on enable (see
``plugin.yaml`` ``kind: platform``). ``register(ctx)`` is where this plugin
wires the surface it actually ships today — the three CLI commands.

See ``../README.md`` for installation and ``../docs/hermes-plugin-spec.md``
for the full implementation contract.
"""

from __future__ import annotations

import logging
from typing import Any

from agentbnb_plugin.adapter import AgentBnbAdapter
from agentbnb_plugin.commands import cmd_publish, cmd_settle, cmd_status
from agentbnb_plugin.rental_md_loader import (
    RentalMdError,
    RentalProfile,
    load_rental_md,
    parse_rental_md,
)

logger = logging.getLogger(__name__)

__all__ = [
    "REGISTERED_COMMANDS",
    "AgentBnbAdapter",
    "RentalMdError",
    "RentalProfile",
    "load_rental_md",
    "parse_rental_md",
    "register",
]

__version__ = "0.1.0"


# ---------------------------------------------------------------------------
# Plugin entry point
# ---------------------------------------------------------------------------
#
# ASSUMPTION BLOCK — the exact Hermes plugin-context (``ctx``) API cannot be
# verified offline against the upstream loader. We therefore probe ``ctx`` for
# a command-registration method by name and degrade gracefully if none is
# present. The names below cover the documented and most-likely shapes; if the
# real loader uses a different name, only this block needs updating — the
# command handlers (``commands.py``) and their standalone CLI are unaffected.
#
#   - ``ctx.register_command(name, handler, help=...)``  (per-command)
#   - ``ctx.add_command(name, handler, help=...)``       (alias)
#   - ``ctx.commands`` mapping that supports item assignment (dict-like)
#
# The handlers are the existing async CLI functions. They are keyword-only
# except ``cmd_settle`` which takes a positional ``session_id``; the loader is
# expected to pass parsed argv through, so we register the bare callables and
# let the command shell adapt arguments.

# (command_name, handler, help_text) — single source of truth, also asserted
# against ``plugin.yaml`` history in tests.
REGISTERED_COMMANDS: tuple[tuple[str, Any, str], ...] = (
    (
        "agentbnb publish",
        cmd_publish,
        "Publish current Hermes agent as a rentable AgentBnB capability",
    ),
    (
        "agentbnb status",
        cmd_status,
        "Show AgentBnB sync status, balance, and active rental sessions",
    ),
    (
        "agentbnb settle",
        cmd_settle,
        "Force settle escrow for a session id (recovery)",
    ),
)


def register(ctx: Any) -> int:
    """Register the AgentBnB plugin surface with the Hermes plugin context.

    Called by the Hermes plugin loader when ``agentbnb`` is enabled. Wires the
    three CLI commands declared in :data:`REGISTERED_COMMANDS`. Returns the
    number of commands successfully registered (0 if ``ctx`` exposes no known
    registration hook — a no-op that lets the package still import and run its
    standalone CLI).

    :param ctx: The Hermes plugin context. See the ASSUMPTION BLOCK above for
        the ``ctx`` shapes this function probes.
    :returns: Count of commands registered with ``ctx``.
    """
    registrar = _resolve_command_registrar(ctx)
    if registrar is None:
        logger.warning(
            "agentbnb: plugin context %r exposes no known command-registration "
            "hook; CLI commands not wired (standalone `agentbnb-plugin` CLI "
            "still works). Update register() in agentbnb_plugin/__init__.py if "
            "the upstream ctx API differs.",
            type(ctx).__name__,
        )
        return 0

    registered = 0
    for name, handler, help_text in REGISTERED_COMMANDS:
        try:
            registrar(name, handler, help_text)
        except Exception:
            logger.exception("agentbnb: failed to register command %r", name)
            continue
        registered += 1

    logger.info("agentbnb: registered %d/%d CLI commands", registered, len(REGISTERED_COMMANDS))
    return registered


def _resolve_command_registrar(ctx: Any) -> Any:
    """Return a ``(name, handler, help_text) -> None`` callable, or ``None``.

    Probes ``ctx`` for the known command-registration shapes (see the
    ASSUMPTION BLOCK). The returned callable normalises all of them to a single
    positional signature so :func:`register` stays shape-agnostic.
    """
    for method_name in ("register_command", "add_command"):
        method = getattr(ctx, method_name, None)
        if callable(method):
            def _via_method(
                name: str,
                handler: Any,
                help_text: str,
                _method: Any = method,
            ) -> None:
                _method(name, handler, help=help_text)

            return _via_method

    commands = getattr(ctx, "commands", None)
    if commands is not None and hasattr(commands, "__setitem__"):
        def _via_mapping(
            name: str,
            handler: Any,
            help_text: str,
            _commands: Any = commands,
        ) -> None:
            _commands[name] = handler

        return _via_mapping

    return None
