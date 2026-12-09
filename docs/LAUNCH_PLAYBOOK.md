# Launch and promotion playbook

What to do, in order, to take Trust Meet public and get its first users. The code is ready for each step; the items marked **You** need your accounts, money or legal details, so no one else can do them for you.

## 1. Switch on search (day 0)

Nothing can rank while robots.txt says `Disallow: /`. That stays until these are set.

1. **You:** buy the domain and add it to the Vercel project (Settings → Domains). Add the DNS records Vercel shows.
2. **You:** in Vercel → Settings → Environment Variables (Production), set:
   - `NEXT_PUBLIC_SITE_URL=https://your-domain` and `WEB_ORIGIN=https://your-domain`
   - `NEXT_PUBLIC_SITE_INDEXABLE=true`
   - every `NEXT_PUBLIC_OPERATOR_*`, `NEXT_PUBLIC_SUPPORT_*` and `NEXT_PUBLIC_GRIEVANCE_*` value (the legal pages show `[placeholders]` until you do)
3. Redeploy. Check that `https://your-domain/robots.txt` now shows `Allow: /` and a `Sitemap:` line.
4. **You:** add the domain to [Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters). Bing's index also feeds ChatGPT search and Copilot, so it matters for AI answers. Submit `/sitemap.xml` in both.
5. In Search Console, use **URL inspection → Request indexing** for `/`, `/alternatives` and every `/vs/...` page.

## 2. Switch on payments

1. **You:** finish Razorpay KYC. Razorpay checks `/terms`, `/privacy`, `/refunds` and `/contact`, so step 1.2 comes first.
2. **You:** add the live Razorpay keys, plan ID and webhook secret in Vercel, as listed in [Payments](PAYMENTS.md). Make one real ₹ purchase yourself and refund it.

Revenue today comes from premium passes (gender filter, region filter, priority matching), Plus (₹499 a month: the same filters all month, plus no ads) and, later, AdSense.

**Prices.** Passes are ₹39 for one day, ₹89 for three and ₹179 for seven; Plus is ₹499 a month. Change them with `PASS_PRICE_1D_INR`, `PASS_PRICE_3D_INR`, `PASS_PRICE_7D_INR`, `PLUS_PRICE_INR` and `NEXT_PUBLIC_PLUS_PRICE_INR` in Vercel, and keep the Razorpay Plus plan at the same price. Watch the funnel after any change.

## 2a. Expert Sessions: onboarding experts and paying them

Expert Sessions are live at `/experts`. People top up a wallet (₹100, ₹250, ₹500, ₹1,000 or ₹2,000 through Razorpay) and call an approved expert, paying the expert's own per-minute rate (₹5 to ₹200). Trust Meet keeps `EXPERT_FEE_PERCENT` of every paid minute (default 20%); the expert earns the rest.

How a call is charged:

- The caller needs at least 5 minutes of balance to start. The first minute is charged when the expert accepts, then each new minute as it starts.
- The call ends by itself when the balance cannot pay for the next minute, after 2 hours, or if one side drops off for 45 seconds. Minutes after both people stop being present are never charged.
- The expert has 60 seconds to accept a request. Unanswered or declined requests cost nothing.

**Supply first.** A directory with no one online sells nothing. Before promoting Expert Sessions to callers, recruit 10 to 20 experts in two or three categories (careers, learning and fitness are the easiest to start with) and ask them to keep set hours online. Share `/experts/studio` with them: they apply there, set their rate and go online from the same page.

**Experts bring their own clients.** Each approved expert's studio has a share box with their profile link (already tagged `utm_source=expert`), Copy and WhatsApp buttons. The link shows a preview card with their name, field and rate. Ask every expert to post it on WhatsApp, Instagram and LinkedIn when they go live: it is the cheapest way to get paying callers, and the console funnel shows the sign-ups under the `expert` source. Expert pages are also in the sitemap, so they can rank for the expert's name.

**Weekly routine in the console (Experts tab):**

1. Review applications. Check qualifications before approving, and be strictest for healthcare, mental wellness, legal and finance. Reject with a note the applicant will see.
2. Pay experts what they are owed by UPI from the business account, then press **Record payout** with the UPI reference. Never record a payout you have not sent. Experts who pressed **Ask for payout** (from ₹100 owed) are listed first with a "Payout asked" tag and the amount filled in; the studio promises payment within 2 working days, so check daily. Recording a payout emails the expert the amount and reference, and they can download a CSV earnings statement from their studio.
3. Look at reports and ratings. Suspend an expert who gets serious reports; they disappear from the directory at once.
4. For a failed or disputed call, return the minutes with **Adjust wallet** on the caller's account (Users tab). For a refund of unused balance to the bank, refund in Razorpay first, then take the same amount out with a negative adjustment.

**Emails sent automatically:** the expert hears when they are approved, rejected or suspended (with your note), and when a payout is recorded. A client on an offline expert's page can press **Email me when … is online**; they get one email the next time that expert goes online. Tell experts that going online in the evening, when clients are waiting, brings calls.

**Before you scale it, talk to a CA** about GST on Trust Meet's share and on wallet top-ups, and about TDS on payments to experts (section 194-O for e-commerce operators). The wallet is "closed" (spendable only on Trust Meet, not withdrawable), which keeps it outside RBI's prepaid-instrument licensing; keep it that way.

## 2b. Meta (Facebook and Instagram) ads

**Open Console > Launch first.** It visits the live site and lists every blocker with the exact fix; start ads only when it says ready.

**Do not start paid ads until these are done.** Meta and Razorpay both review the site, and ads that land on a site with placeholder legal pages get rejected or the ad account gets restricted:

1. Fill in `NEXT_PUBLIC_OPERATOR_NAME`, `NEXT_PUBLIC_OPERATOR_ADDRESS`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_PHONE`, `NEXT_PUBLIC_GRIEVANCE_OFFICER`, `NEXT_PUBLIC_GRIEVANCE_EMAIL` and `NEXT_PUBLIC_JURISDICTION` in Vercel so Terms, Privacy, Refunds and Contact show your real details. Console > Launch checks this for you.
2. Connect your own domain (Meta's domain verification and Razorpay both expect one you own), then set `NEXT_PUBLIC_SITE_URL`, `WEB_ORIGIN` and `NEXT_PUBLIC_SITE_INDEXABLE=true`.
3. Switch on payments with Razorpay live keys (section 2) and make one real purchase and refund yourself.
4. Staff moderation (section 3). Paid traffic brings reports quickly.

**Measurement setup (about 15 minutes):**

1. In Meta Events Manager create a dataset (pixel). Put its ID in Vercel as both `NEXT_PUBLIC_META_PIXEL_ID` (website) and `META_PIXEL_ID` (API).
2. In the dataset's Settings, generate a Conversions API access token and set it as `META_CAPI_TOKEN` on the API only. Never put it in a `NEXT_PUBLIC_` variable.
3. To check it works, copy the code from Events Manager > Test events into `META_TEST_EVENT_CODE`, redeploy, accept all cookies on the site, sign up and buy the cheapest pass. You should see each event twice (browser and server) marked as deduplicated. Then remove `META_TEST_EVENT_CODE` and redeploy.
4. Verify your domain in Business Settings > Brand safety > Domains.

Events sent (only for visitors who choose "Accept all" in the cookie banner):

| Event | When | Value |
|---|---|---|
| PageView | Every page | |
| CompleteRegistration | Account created | |
| InitiateCheckout | Payment window opened | Price |
| Purchase | Day pass or wallet top-up paid | Amount in INR |
| Subscribe | Plus started | Plus price |
| SubmitApplication | Expert applied | |

**Tag every ad link** so the console funnel shows which campaign brings paying users: `https://your-domain/experts?utm_source=facebook&utm_medium=paid&utm_campaign=experts-dec`. In Meta you can put this in the ad's URL parameters field as `utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}`. Ad clicks without tags are still counted as `facebook`. Open Console > Funnel and pick a source to see its funnel; the "Sign-ups by ad source" table compares sources.

**Ad policy: what to promote.** Meta treats apps for meeting strangers as dating and requires written permission before dating ads run (apply through Meta's dating ads permission form, with your business details and safety measures). Until you have it:

- Advertise **Expert Sessions** ("Talk to a verified career coach for ₹10 a minute") and **Communities**, which are not dating. Land them on `/experts` or a community page.
- Never show or imply flirting, romance, "meet girls", or adult content; never target under 18s (set the age to 18+ in every ad set).
- Recruit experts with "Earn by the minute sharing what you know" ads to `/experts/studio`, optimised for the SubmitApplication event.

**Ad copy, expert-recruiting messages, what you can pay per customer and a 14-day plan:** see [ADS_KIT.md](ADS_KIT.md).

**A sensible first test:** ₹500 to ₹1,000 a day, India, 18 to 45, one campaign optimised for CompleteRegistration for the first week (Purchase needs about 50 events a week before Meta can optimise for it), 3 to 4 creatives. After a week, compare cost per sign-up and the paid rate per campaign in the console, keep the winners, and switch the campaign to Purchase once purchases are steady.

## 3. Be ready for the traffic you ask for

- **Moderation must be staffed before promotion.** Every comparison page says reports are reviewed by a moderation team. Grant moderator accounts (`python -m conviya.moderation_ops grant --role moderator`) and check the console queue daily, suspected-minor reports first.
- The 18+ check is self-declared. Random video chat services have been shut down over minors and abuse, so plan stronger age assurance before you scale up.
- Make a real call between two phones on mobile data (not Wi-Fi) to confirm video works through mobile networks.
- Set up a free uptime monitor (for example UptimeRobot) on `https://your-domain/api/ready`.

## 4. Search: what to expect from the comparison pages

Pages: `/alternatives` and `/vs/omegle`, `ometv`, `opentalk`, `azar`, `emeraldchat`, `monkey`, `chitchat`. Each has a short answer first, a comparison table, FAQs and structured data (FAQPage, BreadcrumbList), and they all link to each other. `/llms.txt` summarises the site for AI assistants.

- A new domain usually takes **weeks to a few months** to rank. Nobody can guarantee a position, so treat anyone who promises "page 1" with suspicion.
- "Omegle alternative" alone is very competitive. Longer phrases are realistic first targets: "Omegle alternative India", "OpenTalk alternative", "random video chat India", "talk to strangers in Hindi".
- Links from other real sites help most: startup directories, a launch post, press, YouTube descriptions.
- Re-check every competitor fact every few months and update `checked` in `apps/web/lib/compare.ts`. Only write what a rival's own site or app listing says.

## 5. Promotion channels

Post from your own accounts. Each platform has its own rules on self-promotion, so read them first: getting banned from a community costs more than one post gains.

| Channel | What works |
| --- | --- |
| WhatsApp and Instagram | Your own contacts and Stories first. Link previews now show the Trust Meet card. Members earn a free premium day for each friend who joins (**Give a day, get a day**), so tell early users about it. |
| Instagram Reels / YouTube Shorts | Short screen recordings: "Omegle is gone. Here's what I use now", "Practising English with strangers, day 1", the camera-consent screen. Never show real users without their permission. |
| LinkedIn / X | Founder story: why you built a safer random chat for India, and what you learned. |
| Product Hunt, Indie Hackers, Indian startup directories | One launch day, with screenshots and the share card. These also give the site its first backlinks. |
| Reddit | Only in subreddits that allow launches, such as r/SideProject, and follow each one's rules. Answer questions honestly; don't post the same link everywhere. |
| Colleges and English-practice groups | The English Speaking Practice community and language matching are a real reason to join. |

### Ready-to-post copy

**Short (WhatsApp, X, Story):**
> I built Trust Meet, a free random video chat for adults in India 🇮🇳 Video, voice or text, match by language and interests, and the camera only turns on when both of you accept. Try it: https://your-domain

**Longer (LinkedIn, Product Hunt):**
> Omegle closed in 2023, but people still want an easy way to meet someone new. Most random chat sites are built for the whole world, charge for basic filters, and do little about safety.
>
> Trust Meet is built for India: free video, voice or text chat, free matching by language and up to five interests, an 18+ check on every account, cameras that start only after both people accept, and block and report in every call. There are communities too, for cricket, coding, UPSC prep and English speaking practice, with live lounges.
>
> It runs in the browser, with nothing to install. I'd love your feedback: https://your-domain

### Don't

- Don't buy bot traffic, fake reviews or followers, or show a padded online count. They break Google, Razorpay and app-store rules and destroy trust.
- Don't spam groups or DMs.
- Don't run paid ads until moderation is staffed. Google Ads and Meta both restrict ads for dating and chat-with-strangers services, so read their policies before spending.

## 6. Numbers to watch each week

Open the **Funnel** tab in the operator console (`python -m conviya.console`). It follows everyone who signed up in the last 7, 30 or 90 days through: confirmed 18+ → first call → 3 or more calls → came back another day → saw the paid offer → opened checkout → paid, and highlights the step where most people drop off. Work on that step first.

The site is built to keep people moving:

- New accounts are signed in straight after sign-up and taken to their first chat, where they confirm 18+ in place.
- Someone who skips five people in one visit is offered the gender and region filters once, with a "Not now" option.
- The offer pop-up also shows Plus, and the plans page explains that inviting a friend gives both people a free premium day.

Also watch average call length, reports per 1,000 calls (Overview tab), and which comparison pages bring visitors (Search Console).
