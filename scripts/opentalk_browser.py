"""Inspect JWTs exposed to JavaScript in your own authorized OpenTalk session.

OpenTalk white-label notes
--------------------------
This script is a read-only inspection aid. It opens https://opentalk.club/video/
in a real Chromium browser, lets YOU log in or complete any required steps
manually, then scans localStorage and sessionStorage for JWT-formatted values.

Safety / honesty rules this script follows:

* Read-only: it never clicks, types, submits, consents or navigates for you.
* Redacted: it NEVER prints full token values. JWTs are bearer credentials;
  anyone possessing one may be able to impersonate the authenticated session.
  It prints only source/key, token length, JWT shape and unverified claim
  names plus non-sensitive claim values (alg/typ/iss/aud/exp/iat).
* No persistence: it writes nothing to disk and sends nothing anywhere.
* No reuse: it does not extract tokens for calling OpenTalk's backend.

Legal / policy caveat
---------------------
OpenTalk's Terms of Service (https://opentalk.club/web-terms.html) require
affirmative 18+ consent, forbid sharing personal information, and prohibit
"automated bots, scripts, or tools to access or disrupt the service", and
require written permission to copy parts of the site. You stated you have a
partnership and white-label arrangement -- verify in writing that it covers
this use. Run only against your own authorized session. Do not commit any
captured token.

Better integration path
-----------------------
If your goal is to integrate OpenTalk video/chat into your own application,
prefer a formal white-label arrangement: an official OpenTalk authentication
API or SDK and documented server-to-server backend endpoints rather than
scraping session tokens from a browser. Contact OpenTalk (see ToS contact)
for partner API docs, keys, user provisioning/SSO and moderation webhooks.

Answering the embedded question
-------------------------------
Do you want the JWT generated when opening the website as a guest, or the JWT
associated with a logged-in account? The implementation depends on how
OpenTalk authenticates users. For a white-label + "use its backend and users"
setup you said you want, that is the JWT associated with a logged-in account
(`--mode account`); `--mode guest` inspects a no-signup guest session. Either
way, prefer official API issuance over reading these values from storage, and
do not treat a harvested JWT as approval for replaying it against OpenTalk.

Usage
-----
    pip install playwright
    python -m playwright install chromium
    python scripts/opentalk_browser.py --mode account            # headful, manual login
    python scripts/opentalk_browser.py --mode guest --headless   # no manual steps
    python scripts/opentalk_browser.py --url https://opentalk.club/video/

Note: opentalk.club sits behind Cloudflare bot protection. Headful mode with a
real user completing any challenge/consent is most likely to reach the app;
headless automated runs are commonly challenged (and see the ToS caveat above).
"""

from __future__ import annotations

import argparse
import base64
import json
import re
from typing import Any

from playwright.sync_api import Page, sync_playwright

URL = "https://opentalk.club/video/"

# JWT-formatted value: three base64url segments; signature may be empty.
JWT_PATTERN = re.compile(r"^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$")

# Claims we are willing to echo back. We intentionally do not print subject,
# email, name, or any other potentially identifying/sensitive claim value.
SAFE_CLAIMS = ("iss", "aud", "exp", "iat", "nbf", "scope", "typ")

# Used to scrub accidental token leakage from any free-text we print.
_JWT_SUBSTRING = re.compile(r"eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*")

STORAGE_JS = """
() => {
    const results = [];
    for (const [name, storage] of [
        ["localStorage", localStorage],
        ["sessionStorage", sessionStorage]
    ]) {
        for (let i = 0; i < storage.length; i++) {
            const key = storage.key(i);
            results.push({ source: name, key, value: storage.getItem(key) });
        }
    }
    return results;
}
"""


def inspect_storage(page: Page) -> list[dict[str, Any]]:
    """Return raw storage entries. Caller must redact before printing/persisting."""
    return page.evaluate(STORAGE_JS)


def _b64url_json(segment: str) -> dict[str, Any] | None:
    try:
        padded = segment + "=" * (-len(segment) % 4)
        decoded = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")))
        return decoded if isinstance(decoded, dict) else None
    except Exception:
        return None


def jwt_shape(token: str) -> dict[str, Any]:
    """Unverified JWT metadata. Never returns the token itself or identity claims."""
    parts = token.split(".")
    header = _b64url_json(parts[0]) if len(parts) > 0 else None
    payload = _b64url_json(parts[1]) if len(parts) > 1 else None
    shape: dict[str, Any] = {
        "segments": len(parts),
        "alg": (header or {}).get("alg"),
        "typ": (header or {}).get("typ"),
        "claim_names": sorted((payload or {}).keys()),
        "has_subject": "sub" in (payload or {}),
    }
    for claim in SAFE_CLAIMS:
        if claim in (payload or {}):
            shape[claim] = (payload or {}).get(claim)
    return shape


def redact(text: str) -> str:
    return _JWT_SUBSTRING.sub("JWT_REDACTED", text or "")


def summarize(storage: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Redacted summary safe to print. Never includes token values."""
    summary: list[dict[str, Any]] = []
    for item in storage:
        value = item.get("value") or ""
        entry: dict[str, Any] = {
            "source": item.get("source"),
            "key": item.get("key"),
            "length": len(value),
            "is_jwt": bool(JWT_PATTERN.match(value)),
        }
        if entry["is_jwt"]:
            entry["jwt"] = jwt_shape(value)
        elif value:
            entry["value_preview"] = redact(value[:80]) + ("..." if len(value) > 80 else "")
        summary.append(entry)
    return summary


def main() -> int:
    parser = argparse.ArgumentParser(description="Read-only JWT inspection of your own OpenTalk session.")
    parser.add_argument("--url", default=URL)
    parser.add_argument("--mode", choices=("guest", "account"), default="account",
                        help="guest = no-signup session; account = you log in manually. Answer to the embedded question; "
                             "for white-label use you indicated 'account'. Prefer official API issuance over storage scraping.")
    parser.add_argument("--headless", action="store_true", help="Run without a visible window (often blocked by Cloudflare; see docs).")
    parser.add_argument("--wait-ms", type=int, default=1500, help="Settle time after you finish manual steps.")
    parser.add_argument("--user-data-dir", default=None, help="Reuse a persistent Chromium profile (e.g. to keep your login).")
    args = parser.parse_args()

    print("Read-only inspection. This script prints NO full tokens and saves nothing.", flush=True)
    if args.mode == "account":
        prompt = "Complete any Cloudflare/18+ steps and LOG IN manually in the opened browser, then press Enter here... "
    else:
        prompt = "Complete any Cloudflare/18+ consent steps manually in the opened browser, then press Enter here... "

    with sync_playwright() as p:
        if args.user_data_dir:
            context = p.chromium.launch_persistent_context(args.user_data_dir, headless=args.headless)
            page = context.pages[0] if context.pages else context.new_page()
            close = context.close
        else:
            browser = p.chromium.launch(headless=args.headless)
            context = browser.new_context()
            page = context.new_page()
            close = browser.close

        page.goto(args.url, wait_until="domcontentloaded", timeout=60000)

        if not args.headless:
            input(prompt)
        else:
            print("Headless mode: not waiting for manual login/consent.", flush=True)

        page.wait_for_timeout(args.wait_ms)
        storage = inspect_storage(page)
        results = summarize(storage)

        print(json.dumps({
            "url": args.url,
            "mode": args.mode,
            "storage_entries": len(results),
            "jwt_entries": sum(1 for r in results if r["is_jwt"]),
            "results": results,
        }, indent=2, sort_keys=True))

        close()

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
