# Ads and growth kit

Ready-to-use copy and a 14-day plan for the first paid ads. Set up tracking first ([LAUNCH_PLAYBOOK.md](LAUNCH_PLAYBOOK.md), section 2b), and start only when **Console > Launch** says the site is ready.

## 1. How Trust Meet makes money, and what you can pay for a customer

| Product | Price | Trust Meet keeps |
|---|---|---|
| Day pass / 3-day / 7-day | ₹39 / ₹89 / ₹179 | All of it, less Razorpay's fee |
| Plus | ₹499 a month | All of it, less Razorpay's fee |
| Expert call | Expert's rate per minute (₹5 to ₹200) | 20% of each minute (`EXPERT_FEE_PERCENT`) |

Razorpay's standard fee is about 2% plus GST on it; check your own plan. GST on your share is a question for your CA.

**Worked example:** a client tops up ₹250 and spends it all with a ₹10-a-minute coach (25 minutes). The expert earns ₹200. Trust Meet keeps ₹50, less about ₹6 Razorpay fee, so about **₹44**.

**What this means for ads:**

- On the first purchase alone, an ad can cost up to about ₹40 per paying customer and still break even. Anything above that only pays back if people buy again. Check **Console > Funnel** weekly for repeat top-ups before you raise the budget.
- Sign-ups are cheap and payers are not. Judge ads by **cost per paying user** (ad spend ÷ paying users from that campaign in the funnel), not by cost per click.
- The cheapest customers are the ones experts bring themselves, through the share link in their studio. Those show up in the funnel as source `expert`. Ten active experts who each share their link are worth more than a bigger ad budget at the start.

## 2. Before ads: recruit experts (free, do this first)

Clients who land on an empty directory leave, so get 10 to 20 approved experts, with at least 5 online in the evenings, before spending on client ads.

**Who to approach:** career coaches, interview coaches, fitness and yoga trainers, nutritionists, tutors, language teachers and spoken-English trainers. These already sell their time online and have followers to share their link with. Be strict about qualifications for wellness, health, legal and finance.

**WhatsApp / Instagram DM (copy and personalise the first line):**

> Hi {name}, I liked your posts on {topic}. I run Trust Meet, a site where people pay verified experts by the minute for one-to-one video calls. You set your own rate (₹5 to ₹200 a minute), go online whenever you're free, and keep 80% of every minute, paid to your UPI. There's no fee to join. You also get a profile page and a link to share with your followers, so they can book you without any back-and-forth. Would you like to try it? Apply here (takes 5 minutes): https://YOUR-DOMAIN/experts/studio

**LinkedIn post (from your own profile):**

> We're onboarding the first experts on Trust Meet: career coaches, trainers, tutors and consultants who want to earn from short one-to-one video calls.
> • You set your per-minute rate
> • Go online only when you're free
> • Keep 80%, paid to UPI; request a payout from ₹100
> • Download a statement of every call for your accounts
> Every expert is reviewed before going live. Apply: https://YOUR-DOMAIN/experts/studio

**After approving each expert**, send them this:

> You're live! Three things bring your first calls: (1) share your link from the studio (there's a WhatsApp button) in your status, bio and groups; (2) go online at the same time each evening and say so in your status ("Online 8–10 pm for career questions"); (3) ask your first clients to rate the call, because ratings move you up the list.

## 3. Ad copy

Every ad: age **18+**, India, destination tagged with UTM (section 2b of the playbook). Do not mention dating, flirting, meeting strangers or "random chat" in any ad until Meta has given you dating-ads permission. Use only real expert names, photos and ratings, and only with the expert's permission. Never invent reviews or numbers.

### Client ads (to `/experts`, optimise for CompleteRegistration in week 1)

**A. Career**
- Primary text: Stuck on a job switch, an interview or a salary offer? Talk to a verified career coach on a one-to-one video call. You see the per-minute rate before you call, and you can end any time.
- Headline: Talk to a career coach today
- Description: Pay by the minute. No subscription.
- Link: `/experts?utm_source=facebook&utm_medium=paid&utm_campaign=career`

**B. Fitness and nutrition**
- Primary text: Get a workout or diet plan checked by a verified trainer in a 10-minute video call instead of guessing. Pay only for the minutes you use.
- Headline: Ask a trainer, pay per minute
- Description: Verified experts. Start from a ₹100 wallet.
- Link: `/experts?utm_source=facebook&utm_medium=paid&utm_campaign=fitness`

**C. Learning and spoken English**
- Primary text: Practise spoken English or get help with a tough topic with a verified tutor on video. No packages, no commitment. Just call when you need help.
- Headline: A tutor when you need one
- Description: Per-minute video calls. End any time.
- Link: `/experts?utm_source=facebook&utm_medium=paid&utm_campaign=learning`

**D. Price-led (works well for retargeting site visitors)**
- Primary text: A 10-minute call with a verified coach costs about the same as a coffee. Top up from ₹100, see the rate before you call, and only pay for the minutes you talk.
- Headline: Expert advice from ₹5 a minute
- Description: Verified experts on video.
- Link: `/experts?utm_source=facebook&utm_medium=paid&utm_campaign=retarget`

Only use "from ₹5 a minute" if an approved expert is listed at that rate. Otherwise quote your lowest real rate.

**Creative ideas:** a short screen recording of the directory and a call starting; one real expert (with permission) saying who they help and their rate; a simple card that reads "₹10/min · Verified career coach · Online now".

### Expert recruitment ads (to `/experts/studio`, optimise for SubmitApplication)

**E.**
- Primary text: Coaches, trainers and tutors: earn from short one-to-one video calls. Set your own per-minute rate, go online when you're free, and keep 80%, paid to your UPI.
- Headline: Earn by the minute sharing what you know
- Link: `/experts/studio?utm_source=facebook&utm_medium=paid&utm_campaign=expert-recruit`

**F.**
- Primary text: Already answer questions for free in DMs? Send people your Trust Meet link instead and get paid for every minute of advice. Free to join; every expert is reviewed.
- Headline: Get paid for your advice
- Link: `/experts/studio?utm_source=facebook&utm_medium=paid&utm_campaign=expert-recruit`

## 4. The first 14 days

| Day | Do this |
|---|---|
| Before day 1 | Launch tab shows ready; 10+ approved experts; you have bought and refunded one real purchase yourself. |
| 1 | One campaign, ₹500 a day: ads A, B and C in one ad set, optimised for CompleteRegistration. A second campaign at ₹300 a day with ads E and F if you still need experts. |
| 1 to 3 | Don't change anything; Meta is learning. Check the console daily for reports and payout requests. |
| 4 | Pause any ad with no sign-ups after about ₹500 spent. |
| 7 | In Console > Funnel, pick `facebook` as the source and compare campaigns on paying users. Keep the best two ads, and add ad D as retargeting to site visitors from the last 14 days. |
| 7 to 14 | Raise the budget by about 20% every two days only while cost per paying user stays under about ₹40 (section 1). |
| 14 | Once you have about 50 purchases a week, move the best campaign to optimise for Purchase. Pay experts, and ask the top 5 to share their links again. |

**Stop and fix before spending more** if any of these happen: cost per paying user is far above ₹40 with no repeat buyers; reports are piling up unanswered; experts aren't online in the evening when the ads run (schedule the ads for those hours).
