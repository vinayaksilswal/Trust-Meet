"""The hosted API keeps the schema and maintenance going by itself when the worker is not running."""

import asyncio

import httpx

from conviya import main
from conviya.event_loop import factory
from conviya.maintenance import SWEEP_KEY, maintain_once
from conviya.runtime import MAINTENANCE_KEY, cache, engine
from test_moderation import local_database


def test_requests_migrate_once_and_run_maintenance_at_most_every_few_seconds(monkeypatch):
    local_database()  # Skips unless the API's settings point at a local database.
    migrations = []
    monkeypatch.setattr(main, "upgrade_to_head", lambda: migrations.append(1))
    monkeypatch.setitem(main.schema, "checked", False)
    monkeypatch.setattr(main.app.state, "dedicated_worker", True, raising=False)

    async def exercise():
        try:
            await cache.delete(SWEEP_KEY, MAINTENANCE_KEY)
            transport = httpx.ASGITransport(app=main.app)
            async with httpx.AsyncClient(transport=transport, base_url="http://api") as api:
                assert (await api.get("/health")).status_code == 200
                assert migrations == [] and not await cache.exists(SWEEP_KEY)  # Health checks do no work.

                await api.get("/site")
                await api.get("/site")
                assert migrations == [1]  # Once per process.
                assert await cache.exists(SWEEP_KEY)
                assert not await maintain_once()  # Another pass waits for the interval.

                await cache.delete(SWEEP_KEY)
                assert await maintain_once()
        finally:
            await cache.delete(SWEEP_KEY)
            await cache.aclose()
            await engine.dispose()

    with asyncio.Runner(loop_factory=factory) as runner:
        runner.run(exercise())
