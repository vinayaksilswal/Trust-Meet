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

Revenue today comes from premium passes (gender filter, region filter, priority matching), Plus (₹199 a month: the same filters all month, plus no ads) and, later, AdSense.

**Check your prices before launch.** The defaults are ₹999 for one day, ₹1,999 for three and ₹2,999 for seven, while Plus is ₹199 a month and includes the same filters. At those prices almost nobody will buy a pass. Set `PASS_PRICE_1D_INR`, `PASS_PRICE_3D_INR`, `PASS_PRICE_7D_INR` and `PLUS_PRICE_INR` in Vercel to prices that make sense side by side, then watch the funnel.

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
