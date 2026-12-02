from uuid import uuid4

import httpx

from test_foundation import origin
from test_moderation import adult, console_client, local_database, make_staff


def client():
    return httpx.Client(base_url=origin + "/api", headers={"Origin": origin}, timeout=20)


def fresh_slug():
    return "t-" + uuid4().hex[:10]


def test_directory_and_community_pages_are_public_but_posts_need_an_adult_account():
    anonymous = client()
    try:
        listing = anonymous.get("communities").json()
        assert any(item["slug"] == "cricket" and item["official"] for item in listing["communities"])
        detail = anonymous.get("communities/cricket").json()
        assert detail["joined"] is False and detail["role"] is None
        assert anonymous.get("communities/cricket/posts").status_code == 401
        assert anonymous.get("communities/no-such-place").status_code == 404
    finally:
        anonymous.close()


def test_members_post_vote_comment_and_community_moderators_remove_and_ban():
    owner, member, outsider = client(), client(), client()
    try:
        people = [adult(person) for person in (owner, member, outsider)]
        slug = fresh_slug()
        created = owner.post("communities", json={"slug": slug, "name": "Test Club", "category": "other",
                                                  "description": "A community created by the test suite."})
        assert created.status_code == 201 and created.json()["role"] == "owner"
        assert owner.post("communities", json={"slug": slug, "name": "Again", "category": "other",
                                               "description": "Same address should be refused."}).status_code == 409

        assert member.post(f"communities/{slug}/posts", json={"title": "Hello there"}).status_code == 403
        assert member.post(f"communities/{slug}/join").json() == {"joined": True}
        assert owner.get(f"communities/{slug}").json()["member_count"] == 2
        assert member.post(f"communities/{slug}/posts", json={"title": "Call me on 98765 43210"}).status_code == 422

        post = member.post(f"communities/{slug}/posts", json={"title": "First post", "body": "Hi all"}).json()
        assert owner.post(f"communities/{slug}/posts/{post['id']}/vote", json={"value": 1}).json() == {"score": 1, "my_vote": 1}
        assert outsider.post(f"communities/{slug}/posts/{post['id']}/vote", json={"value": -1}).json()["score"] == 0
        assert outsider.post(f"communities/{slug}/posts/{post['id']}/comments", json={"body": "Not a member"}).status_code == 403
        comment = owner.post(f"communities/{slug}/posts/{post['id']}/comments", json={"body": "Welcome!"}).json()
        thread = member.get(f"communities/{slug}/posts/{post['id']}").json()
        assert thread["post"]["comment_count"] == 1 and thread["comments"][0]["body"] == "Welcome!"
        assert [item["id"] for item in member.get(f"communities/{slug}/posts", params={"sort": "new"}).json()["posts"]] == [post["id"]]

        # Ordinary members cannot remove other people's content; the owner can.
        assert member.post(f"communities/{slug}/comments/{comment['id']}/remove").status_code == 404
        assert owner.post(f"communities/{slug}/posts/{post['id']}/remove").status_code == 204
        assert member.get(f"communities/{slug}/posts/{post['id']}").status_code == 404
        assert owner.get(f"communities/{slug}").json()["post_count"] == 0

        assert member.post(f"communities/{slug}/members/{people[0]['id']}/ban").status_code == 404
        assert owner.post(f"communities/{slug}/members/{people[1]['id']}/ban").status_code == 204
        assert member.get(f"communities/{slug}").json()["banned"] is True
        assert member.post(f"communities/{slug}/join").status_code == 403
        assert owner.post(f"communities/{slug}/leave").status_code == 409
    finally:
        for person in (owner, member, outsider):
            person.close()


def test_reported_posts_reach_the_staff_queue_and_can_be_taken_down(console):
    database = local_database()
    author, reporter, staff_site = client(), client(), client()
    moderator = None
    try:
        people = [adult(person) for person in (author, reporter, staff_site)]
        make_staff(database, people[2]["id"], "moderator")
        moderator = console_client(people[2])
        assert author.post("communities/coding/join").status_code == 200
        post = author.post("communities/coding/posts", json={"title": "Totally legit crypto scheme " + uuid4().hex}).json()
        assert author.post(f"communities/coding/posts/{post['id']}/report", json={"category": "scam"}).status_code == 422
        assert reporter.post(f"communities/coding/posts/{post['id']}/report", json={"category": "scam"}).status_code == 202

        queue = moderator.get("moderation/reports").json()["reports"]
        item = next(row for row in queue if row["kind"] == "post" and post["title"] in row["content"])
        assert item["subject"]["id"] == people[0]["id"] and item["community"] == "Coders of India"
        assert moderator.post(f"moderation/reports/{item['ref']}", json={"action": "remove"}).json() == {"state": "actioned"}
        assert reporter.get(f"communities/coding/posts/{post['id']}").status_code == 404
        assert author.get("me").status_code == 200  # Removing content does not suspend the author.
    finally:
        for person in (author, reporter, staff_site, moderator):
            if person:
                person.close()


def test_lounges_and_matching_are_limited_to_members():
    host, guest = client(), client()
    try:
        adult(host), adult(guest)
        slug = fresh_slug()
        assert host.post("communities", json={"slug": slug, "name": "Lounge Club", "category": "music",
                                              "description": "Testing lounges and member matching."}).status_code == 201
        lounge = host.post(f"communities/{slug}/lounges", json={"title": "Jam session", "mode": "audio"}).json()
        assert guest.post(f"communities/{slug}/lounges/{lounge['id']}/join").status_code == 403
        search = {"search_id": str(uuid4()), "mode": "text", "start": True, "auto_connect": True, "community": slug}
        assert guest.post("matchmaking/search", json=search).status_code == 403

        assert guest.post(f"communities/{slug}/join").status_code == 200
        assert guest.post(f"communities/{slug}/lounges/{lounge['id']}/join").json() == lounge
        assert guest.get(f"rooms/{lounge['id']}").json()["state"] == "approved"
        assert host.get(f"communities/{slug}/lounges").json()["lounges"][0]["people"] == 2

        assert host.post("matchmaking/search", json=search).json()["waiting"]
        call = guest.post("matchmaking/search", json=search | {"search_id": str(uuid4())}).json()["conversation"]
        assert call and call["state"] == "active"
    finally:
        host.close()
        guest.close()


def test_invites_reward_both_people_once_the_friend_is_a_verified_adult():
    inviter, friend = client(), client()
    try:
        adult(inviter)
        from test_foundation import signed_in_account
        signed_in_account(friend)
        code = inviter.get("referrals").json()["code"]
        assert inviter.post("referrals/claim", json={"code": code}).status_code == 422
        assert friend.post("referrals/claim", json={"code": code}).json() == {"claimed": True, "rewarded": False}
        assert friend.post("referrals/claim", json={"code": code}).status_code == 409
        assert inviter.get("referrals").json()["rewarded"] == 0
        assert friend.post("eligibility", json={"birth_date": "1992-02-02"}).json() == {"eligible": True}
        stats = inviter.get("referrals").json()
        assert stats["invited"] == 1 and stats["rewarded"] == 1
        assert inviter.get("me").json()["premium_until"] and friend.get("me").json()["premium_until"]
    finally:
        inviter.close()
        friend.close()
