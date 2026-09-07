"""In-process event bus.

V0.1 keeps this synchronous and in-memory. The interface is the contract
(rule 15): a queue-backed bus can replace it later without touching callers.
"""

from __future__ import annotations

import logging
from collections import defaultdict
from collections.abc import Callable

from .models import Event

logger = logging.getLogger("vibe_kanban_ops.events")

EventHandler = Callable[[Event], None]


class EventBus:
    """Minimal pub/sub keyed by ``Event.type``."""

    def __init__(self) -> None:
        self._handlers: dict[str, list[EventHandler]] = defaultdict(list)

    def subscribe(self, event_type: str, handler: EventHandler) -> None:
        self._handlers[event_type].append(handler)

    def publish(self, event: Event) -> None:
        for handler in self._handlers.get(event.type, ()):
            try:
                handler(event)
            except Exception:  # a bad subscriber must not kill the run
                logger.exception("event handler failed for %s", event.type)
