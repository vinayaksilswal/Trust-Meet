# Market and growth research prompt

Paste the prompt below into a research assistant that can search the web, such as Claude with web search or Research turned on. It works best when run in full, but each numbered part can also be run on its own. The facts in the "Business today" section come from this repository; update them when prices or features change.

Things to check in the answers:

- Ask for sources, and check any number you plan to act on, especially fees, tax rules and ad policies, which change often.
- Treat ad-cost benchmarks as rough guides only. Your own Console → Funnel numbers after two weeks of ads count for more than anything the research finds.
- Run it again every quarter, and paste in your real funnel numbers (sign-ups, paying users, top-ups, minutes, cost per paying user) where the prompt asks for them.

---

## The prompt

```text
You are a market researcher and growth strategist for an Indian consumer internet startup. Research the web thoroughly, cite a source (with a link and date) for every number and every claim about a competitor, say when a figure is an estimate, and prefer sources from 2025–2026. Where sources disagree, say so. Do not invent figures. If you cannot find something, say so and give the best proxy you can find.

## Business today

Trust Meet (trust-meet.vercel.app) is an Indian website with three products:

1. Expert Sessions (main focus): clients top up a prepaid wallet (₹100–₹2,000 by Razorpay) and pay verified experts by the minute for one-to-one video calls. Experts set their own rate, from ₹5 to ₹200 a minute, and keep 80%. Trust Meet keeps 20%. Categories: career and business, fitness and nutrition, learning and coaching, mental wellness, healthcare, legal and finance, astrology. Experts apply, are reviewed by staff, go online when they are free, and can share a tracked profile link. Clients can ask to be emailed when an offline expert comes online.
2. Random video and text chat with filters for adults (18+), with passes at ₹39 for 1 day, ₹89 for 3 days and ₹179 for 7 days, and a Plus subscription at ₹499 a month.
3. Free interest-based communities and private group video rooms.

Constraints: early stage with no revenue yet; one founder; small budget (starting with Meta ads at ₹500–₹1,000 a day); must stay within Indian law (IT Rules 2021 grievance officer, DPDP Act 2023, GST, TDS under section 194-O) and Meta's advertising policies (dating-style products need Meta's written permission).

[Optional: paste your latest Console → Funnel numbers here: visitors, sign-ups, 18+ verified, first top-up, repeat top-up, average top-up, minutes per call, cost per paying user by campaign.]

## Research and answer these

1. Market size and demand in India
   - Size and growth of paid one-to-one online consultation in India by category: career coaching, fitness and nutrition, tutoring and spoken English, astrology, mental wellness, legal and finance advice. Give TAM/SAM/SOM-style estimates with clear assumptions.
   - Which categories have the most willingness to pay per minute, and typical price per minute or per session in each.
   - Search-demand signals (Google Trends and keyword volume where available) for the main category terms in English and Hindi.

2. Competitors and pricing
   - Map the direct and adjacent competitors in India and globally. Include per-minute expert-call marketplaces (for example astrology talk apps), expert and creator booking platforms (session and booking tools for creators), coaching and tutoring marketplaces, and mental-wellness apps.
   - For each: business model, commission or take rate, pricing to clients, payout terms for experts, minimum top-ups, first-call offers, rough traffic or download figures, and funding.
   - What they do in onboarding, trust and safety and retention that Trust Meet does not do yet.

3. Positioning
   - Recommend one or two launch categories (a beachhead) where Trust Meet can win first, and explain why: demand, competition, expert supply, willingness to pay, and ad-policy risk.
   - Write a one-sentence positioning statement and three value propositions each for clients and for experts.

4. Pricing and unit economics
   - Is a 20% take rate competitive? Compare it with peers, and model 15%, 20%, 25% and 30% against what that does to expert supply.
   - Model the contribution per paying client. Use a ₹250 average top-up, Razorpay's fees (about 2% plus GST on the fee; check current rates), a video cost of about ₹0.1–0.5 a minute (estimate it), and 1–3 purchases a client. Give the break-even cost per acquisition for paid ads.
   - Should the wallet offer bonus credit (for example "pay ₹500, get ₹550"), a first-call discount, or a free first 3 minutes? Give each option's cost, the evidence for it from competitors, and the risks.
   - Do the ₹39/₹89/₹179 passes and ₹499 Plus price fit Indian price expectations for similar apps?

5. Customer acquisition (ranked by expected cost per paying user)
   - Meta ads: current Indian benchmarks for CPM, CPC and cost per lead for these categories; which creatives and offers work; and the policy rules that apply to each category (especially health, wellness, finance, astrology and anything that resembles dating).
   - Google Search ads for high-intent keywords, with example keywords and estimated cost per click.
   - Free and owned channels: SEO (which page types and keywords expert profile pages can rank for), YouTube Shorts and Instagram Reels made with experts, WhatsApp communities, Telegram, LinkedIn and college ambassador programs.
   - Expert-led growth: how competitors get experts to bring their own audience, and what incentives work (lower commission for clients they bring, referral bonuses, leaderboards).
   - Referral programs for clients: structures that work in India, and their cost.

6. Expert supply
   - Where to find the first 50 high-quality experts in the recommended categories, and the message and offer most likely to get them to join.
   - Which verification steps peers use for each category (for example registration numbers for doctors and lawyers, certifications for coaches).
   - What keeps experts active (payout speed, minimum guaranteed calls, ranking, tools).

7. Retention and lifetime value
   - Typical repeat-purchase rates and lifetime value in per-minute consultation apps.
   - Product features that raise repeat use: scheduled bookings, packages and subscriptions with an expert, follow-up chat, reminders, reviews.

8. Legal, tax and payments (India)
   - GST on the platform fee versus the full call value; TDS under 194-O for e-commerce operators paying experts; and whether a closed wallet stays outside RBI prepaid payment instrument rules.
   - Rules that apply by category: telemedicine guidelines for health, rules on legal and financial advice, and disclaimers for astrology and wellness.
   - DPDP Act 2023 obligations for a platform like this.
   Flag anything that needs a chartered accountant or lawyer, and do not present it as final advice.

9. Risks
   - The top 10 risks (regulation, payment-gateway risk, ad-account bans, fraud and chargebacks, expert quality, safety incidents, competitor responses), each with likelihood, impact and how to reduce it.

## Output format

- Start with a one-page executive summary: the 5 most important findings and the 5 actions to take in the next 30 days.
- Then one section per question above, with tables where they help (competitors, pricing, channel costs).
- Then a 90-day growth plan with weekly milestones, budgets in ₹ and target metrics: experts approved, experts online in the evening, sign-ups, first top-ups, repeat rate, cost per paying user, and monthly revenue.
- Then a 12-month financial projection in three scenarios (low, base, high), with every assumption written out.
- End with a list of all sources.
```

---

## Smaller follow-up prompts

Use these after the main report, one at a time:

1. **Competitor teardown:** "Sign up as a client on {competitor} (describe it; don't log in for me). List every step from landing page to first paid minute, every offer shown, the minimum top-up, how the price is displayed, and what happens when the balance runs low. Compare it step by step with Trust Meet's flow: landing on /experts → profile → sign up → 18+ check → top up ₹100+ → call."
2. **Ad creatives:** "Write 10 Meta ad variations for {category} expert calls in India, in English and Hinglish. They must follow Meta's policy for {category}, contain no invented testimonials or numbers, and use a hook in the first 5 words. Also suggest a 15-second Reels script for each of the top 3."
3. **SEO plan:** "Give 50 long-tail keywords (with estimated Indian monthly searches) that a page like /experts/{id} or a category page like 'talk to a career coach online' could rank for, grouped by intent, with a page template for each group."
4. **Expert offer:** "Design an expert onboarding offer for the first 50 experts in {category} (for example a lower commission for 3 months, a featured listing, or a guaranteed first-call bonus). Model what each would cost Trust Meet, and write the outreach message."
5. **Pricing test:** "Design an A/B test of wallet bonus credit against a first-call discount. Include the hypothesis, the metric, the sample size needed at ~50 purchases a week, how long to run it, and the stop rules."
