"""Runtime site controls.

Admins change these from the admin portal without a redeploy: a site-wide announcement and
switches that pause new sign-ups, matching, community posting and lounges (for incidents,
maintenance or abuse waves). Each API instance caches the values for a few seconds, so a change
reaches every instance within CACHE_SECONDS.
"""

from time import monotonic
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, StringConstraints
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .models import SiteSetting
from .runtime import database


router = APIRouter(prefix="/site", tags=["site"])
Db = Annotated[AsyncSession, Depends(database)]
CACHE_SECONDS = 5
KEY = "controls"


class Controls(BaseModel):
    announcement: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""
    announcement_tone: Literal["info", "warning"] = "info"
    signups_open: bool = True
    matchmaking_open: bool = True
    posting_open: bool = True
    lounges_open: bool = True


_cached: tuple[float, Controls] | None = None


async def controls(db: AsyncSession, *, fresh: bool = False) -> Controls:
    global _cached
    if not fresh and _cached and _cached[0] > monotonic():
        return _cached[1]
    row = await db.scalar(select(SiteSetting).where(SiteSetting.key == KEY))
    value = Controls.model_validate(row.value) if row else Controls()
    _cached = (monotonic() + CACHE_SECONDS, value)
    return value


def forget():
    global _cached
    _cached = None


PAUSED = {
    "signups_open": "New sign-ups are paused for a short while. Please try again later.",
    "matchmaking_open": "Matching is paused for maintenance. Please try again shortly.",
    "posting_open": "Posting is paused for a short while. Please try again later.",
    "lounges_open": "Lounges are paused for a short while. Please try again later.",
}


async def require_open(db: AsyncSession, switch: Literal["signups_open", "matchmaking_open", "posting_open", "lounges_open"]):
    if not getattr(await controls(db), switch):
        raise HTTPException(503, PAUSED[switch])


@router.get("")
async def public_controls(db: Db):
    return (await controls(db)).model_dump()
