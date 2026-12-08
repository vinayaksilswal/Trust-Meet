"""Operator console: the admin portal and moderation queue, served by the backend on this machine only.

The public website has no admin or moderation pages and its proxy does not forward these routes,
and the deployed API does not mount them. The console is a separate app that an operator starts
locally with the target environment's credentials, the same way as `conviya.moderation_ops`:

    python -m conviya.console            # http://127.0.0.1:8100

It listens on the loopback interface only, refuses requests addressed to any other host name
(which blocks DNS rebinding), and only accepts sign-ins from accounts with a staff role.
Admins see everything; moderators see the report queue, account search and the decision log.
"""

import argparse
import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import delete, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from . import admin, admin_experts, admin_launch, identity, moderation  # noqa: F401  (these add routes to admin.router)
from .config import settings
from .models import LoginSession, StaffRole, User
from .runtime import cache, database, digest, engine, new_token, now

COOKIE = "conviya_console"
STATIC = Path(__file__).with_name("console_static")
LOOPBACK = {"127.0.0.1", "localhost", "[::1]"}
Db = Annotated[AsyncSession, Depends(database)]


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    await cache.aclose()
    await engine.dispose()


app = FastAPI(title="Trust Meet operator console", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def loopback_only(request: Request, call_next):
    host = request.headers.get("host", "")
    name = host.rsplit(":", 1)[0] if not host.endswith("]") else host
    client = request.client.host if request.client else ""
    if name not in LOOPBACK or client not in {"127.0.0.1", "::1"}:
        return JSONResponse({"detail": "The console only answers on this machine."}, 421)
    if request.method not in {"GET", "HEAD"} and request.headers.get("origin") != f"http://{host}":
        return JSONResponse({"detail": "Request origin is not allowed."}, 403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; "
        "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    return response


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    fields = [".".join(str(piece) for piece in error["loc"] if piece != "body") for error in exc.errors()]
    return JSONResponse({"detail": "Check the submitted fields.", "fields": fields}, 422)


@app.exception_handler(SQLAlchemyError)
async def database_error(request: Request, exc: SQLAlchemyError):
    return JSONResponse({"detail": "The database is unavailable. Check DATABASE_URL for this environment."}, 503)


async def console_user(request: Request, db: Db) -> User:
    """Replaces the website session for every route in the console: only console sessions of staff count."""
    token = request.cookies.get(COOKIE, "")
    if len(token) != 43:
        raise HTTPException(401, "Sign in to continue.")
    user = await db.scalar(
        select(User).join(LoginSession).join(StaffRole, StaffRole.user_id == User.id)
        .where(LoginSession.token_hash == digest(token), LoginSession.expires_at > now(), User.status == "active"))
    if not user:
        raise HTTPException(401, "Your session has expired. Sign in again.")
    return user


app.dependency_overrides[identity.current_user] = console_user


@app.post("/console/login")
async def login(payload: identity.Credentials, request: Request, response: Response, db: Db):
    await identity.auth_limits(request, payload.email, "console")
    user = await db.scalar(select(User).where(User.email == payload.email.casefold()))
    try:
        async with identity.hash_slots:
            await asyncio.to_thread(identity.hasher.verify, user.password_hash if user else identity.dummy_hash, payload.password)
    except identity.VerifyMismatchError as err:
        raise HTTPException(401, "Email or password is incorrect.") from err
    if not user or user.status != "active" or not await db.get(StaffRole, user.id):
        raise HTTPException(401, "Email or password is incorrect, or this account has no staff role.")
    token = new_token()
    db.add(LoginSession(token_hash=digest(token), user_id=user.id, expires_at=now() + identity.session_lifetime))
    await db.commit()
    response.set_cookie(COOKIE, token, max_age=int(identity.session_lifetime.total_seconds()),
                        httponly=True, samesite="strict", path="/")
    return {"message": "Signed in."}


@app.post("/console/logout", status_code=204)
async def logout(request: Request, response: Response, db: Db):
    token = request.cookies.get(COOKIE, "")
    if len(token) == 43:
        await db.execute(delete(LoginSession).where(LoginSession.token_hash == digest(token)))
        await db.commit()
    response.delete_cookie(COOKIE, httponly=True, samesite="strict", path="/")


@app.get("/console/session")
async def session(user: Annotated[User, Depends(console_user)], db: Db):
    role = await db.get(StaffRole, user.id)
    return {"name": user.display_name, "email": user.email, "role": role.role,
            "environment": settings.environment, "site": settings.web_origin}


app.include_router(admin.router)
app.include_router(moderation.router)
app.mount("/static", StaticFiles(directory=STATIC), name="static")


@app.get("/", include_in_schema=False)
async def index():
    return FileResponse(STATIC / "index.html")


def main():
    parser = argparse.ArgumentParser(description="Trust Meet operator console (this machine only)")
    parser.add_argument("--port", type=int, default=8100)
    args = parser.parse_args()
    import uvicorn

    from .event_loop import factory

    print(f"Trust Meet console for {settings.web_origin} ({settings.environment}) at http://127.0.0.1:{args.port}")
    config = uvicorn.Config(app, host="127.0.0.1", port=args.port, access_log=False)
    with asyncio.Runner(loop_factory=factory) as runner:
        runner.run(uvicorn.Server(config).serve())


if __name__ == "__main__":
    main()
