import pytest
import redis
from sqlalchemy.engine import make_url

from conviya.config import settings
from test_moderation import console  # noqa: F401  (the operator console fixture, shared by every test file)


@pytest.fixture(autouse=True, scope="module")
def fresh_rate_limits():
    # Sign-in limits are per IP, and the whole suite signs in from one address, so later files would
    # hit them. Clear them between files, only on a local Redis.
    if make_url(settings.redis_url.replace("rediss://", "redis://", 1)).host not in {"127.0.0.1", "localhost", "::1"}:
        return
    client = redis.Redis.from_url(settings.redis_url)
    try:
        keys = list(client.scan_iter("conviya:limit:*"))
        if keys:
            client.delete(*keys)
    except redis.RedisError:
        pass
    finally:
        client.close()
