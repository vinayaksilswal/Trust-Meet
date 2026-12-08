// Comparison pages for people searching for alternatives to other random chat services.
// Keep every statement about another service factual and checkable, and date it. Never claim
// anything about a rival that its own site or app listing does not say. Names are trademarks of
// their owners and are used only to identify those services.

export const checkedOn = "2 December 2026";
/** When the comparison set as a whole last changed. */
export const updatedOn = "7 December 2026";

export type Row = { feature: string; us: string; them: string };
export type Faq = { q: string; a: string };
export type Rival = {
  slug: string;
  name: string;
  /** Date its facts were last checked against its own site, when later than `checkedOn`. */
  checked?: string;
  checkedIso?: string;
  title: string;
  description: string;
  answer: string;
  about: string[];
  rows: Row[];
  reasons: string[];
  faqs: Faq[];
};

const notStated = "Not stated on its homepage";

const ours = {
  video: "Yes, plus voice-only and text-only modes",
  age: "Every account completes an 18+ date-of-birth check before its first call",
  consent: "Camera and microphone stay off until both people accept",
  safety: "Block and report in every call, reviewed by a moderation team",
  match: "By language and up to five shared interests",
  community: "Interest communities with posts, live lounges and member matching",
  price: "Free. A paid pass or Plus unlocks gender and region filters; Plus also removes ads",
  app: "Works in the browser on phone and computer, no download",
};

export const rivals: Record<string, Rival> = {
  omegle: {
    slug: "omegle",
    name: "Omegle",
    title: "Omegle alternative in India: Trust Meet vs Omegle",
    description: "Omegle closed in November 2023. Trust Meet is a free, India-first random video, voice and text chat for verified adults, with consent before camera and reporting in every call.",
    answer: "Omegle shut down in November 2023, so it is no longer available. Trust Meet is a free alternative for adults in India: random one-to-one video, voice or text chat where cameras turn on only after both people accept, every account passes an 18+ check, and anyone can block or report in a call.",
    about: [
      "Omegle was a website that paired strangers for anonymous text or video chats. Its founder closed it in November 2023, and the site no longer offers chat.",
      "Many people still search for Omegle when they want to meet someone new. Trust Meet keeps the simple part, one click to talk to someone new, and adds the safety tools that random chat usually lacks.",
    ],
    rows: [
      { feature: "Available today", us: "Yes", them: "No. Closed in November 2023" },
      { feature: "Video chat", us: ours.video, them: "Previously text and video" },
      { feature: "Age check", us: ours.age, them: "Not available" },
      { feature: "Camera consent", us: ours.consent, them: "Not available" },
      { feature: "Block and report", us: ours.safety, them: "Not available" },
      { feature: "Choose who you meet", us: ours.match, them: "Not available" },
      { feature: "Communities", us: ours.community, them: "Not available" },
      { feature: "Price", us: ours.price, them: "Not available" },
    ],
    reasons: [
      "It works today, in the browser, with nothing to install.",
      "Only adults: every account completes an 18+ check before it can join a call.",
      "No surprise cameras: video starts only when both people accept.",
      "Built for India, with language matching and communities for cricket, UPSC prep, coding and more.",
    ],
    faqs: [
      { q: "Is Omegle still working?", a: "No. Omegle shut down in November 2023 and no longer offers chat." },
      { q: "What is the best Omegle alternative in India?", a: "Trust Meet is a free, India-first option: random one-to-one video, voice or text chat for verified adults, with camera consent, blocking and reporting in every call, and communities for shared interests." },
      { q: "Is Trust Meet free like Omegle was?", a: "Yes. Random video, voice and text chat, communities and private rooms are free. An optional Plus plan removes ads." },
      { q: "Is Trust Meet anonymous?", a: "Other people see only your display name. You need an account so that blocks, reports and the 18+ check work, but your email and date of birth are never shown to anyone you meet." },
    ],
  },
  ometv: {
    slug: "ometv",
    name: "OmeTV",
    title: "OmeTV alternative in India: Trust Meet vs OmeTV",
    description: "Compare Trust Meet and OmeTV. Trust Meet is free random video, voice and text chat for verified adults in India, with camera consent, interest matching and communities.",
    answer: "OmeTV is a free random video chat with a website and mobile apps. Trust Meet is a free, India-first alternative for adults that adds voice-only and text-only modes, an 18+ check on every account, cameras that turn on only after both people accept, matching by language and interests, and interest communities.",
    about: [
      "OmeTV describes itself as a free video chat that connects you with random people worldwide, on the web and in its Android and iOS apps.",
      "Trust Meet is built for people in India who want the same quick way to meet someone new, with more control over who they meet and how.",
    ],
    rows: [
      { feature: "Random video chat", us: ours.video, them: "Yes" },
      { feature: "Where it works", us: ours.app, them: "Website plus Android and iOS apps" },
      { feature: "Price", us: ours.price, them: "Free, according to its homepage" },
      { feature: "Age check", us: ours.age, them: notStated },
      { feature: "Camera consent", us: ours.consent, them: notStated },
      { feature: "Choose who you meet", us: ours.match, them: notStated },
      { feature: "Communities", us: ours.community, them: notStated },
    ],
    reasons: [
      "Pick video, voice or text, so you can talk without showing your face.",
      "Match on language and shared interests instead of pure chance.",
      "Join communities for cricket, coding, music, UPSC prep and more, then meet members one to one.",
      "No app to install: it runs in Chrome, Safari, Edge and Firefox.",
    ],
    faqs: [
      { q: "Is there an Indian alternative to OmeTV?", a: "Yes. Trust Meet is built in India for adults: free random video, voice and text chat with language and interest matching, an 18+ check and camera consent." },
      { q: "Can I use Trust Meet without video?", a: "Yes. Choose voice-only or text-only before you connect, and switch any time." },
      { q: "Do I need to install an app?", a: "No. Trust Meet runs in the browser on phones and computers." },
      { q: "Is Trust Meet free?", a: "Yes. Chat, communities and private rooms are free. An optional Plus plan removes ads." },
    ],
  },
  opentalk: {
    slug: "opentalk",
    name: "OpenTalk",
    title: "OpenTalk alternative: Trust Meet vs OpenTalk",
    description: "Compare Trust Meet and OpenTalk. Practise conversation with real people over voice, video or text on Trust Meet, matched by language and interests, free in the browser.",
    answer: "OpenTalk is a mobile app known for voice calls with strangers, often to practise spoken English. Trust Meet is a free browser-based alternative for adults in India: voice, video or text one-to-one calls, matching by language and up to five interests, interest communities with live lounges, and an 18+ check with blocking and reporting in every call.",
    about: [
      "OpenTalk is a mobile app that many people in India use to talk to strangers on voice calls, often to practise spoken English. Check its app store listing for its current features and plans.",
      "Trust Meet suits the same goal, regular conversation practice with real people, and adds video and text, interest matching, and communities where you can find the same people again.",
    ],
    rows: [
      { feature: "Voice calls with strangers", us: "Yes, plus video and text", them: "Yes" },
      { feature: "Where it works", us: ours.app, them: "Mobile app" },
      { feature: "Choose who you meet", us: ours.match, them: "See its app listing" },
      { feature: "Communities", us: ours.community, them: "See its app listing" },
      { feature: "Age check", us: ours.age, them: "See its app listing" },
      { feature: "Price", us: ours.price, them: "See its app listing" },
    ],
    reasons: [
      "Practise English, Hindi or another language by matching on language first.",
      "Find people with the same interests, then meet them again in a community lounge.",
      "Use it on a laptop or phone browser without installing anything.",
      "Every call has block and report, and every account passes an 18+ check.",
    ],
    faqs: [
      { q: "Can I practise spoken English on Trust Meet?", a: "Yes. Pick English as your language and choose voice or video. You can also join the English Speaking Practice community and go live in a lounge with other members." },
      { q: "Is Trust Meet only an app?", a: "No. Trust Meet works in the browser on phones and computers, with nothing to install." },
      { q: "Is Trust Meet free?", a: "Yes. Voice, video and text chat, communities and private rooms are free. An optional Plus plan removes ads." },
      { q: "Is Trust Meet safe?", a: "Every account completes an 18+ check, cameras stay off until both people accept, and you can block or report anyone during a call. Reports go to a moderation team." },
    ],
  },
  azar: {
    slug: "azar",
    name: "Azar",
    checked: "7 December 2026",
    checkedIso: "2026-12-07",
    title: "Azar alternative in India: Trust Meet vs Azar",
    description: "Compare Trust Meet and Azar. Trust Meet is free random video, voice and text chat for adults in India, with free language and interest matching and camera consent.",
    answer: "Azar is a global video chat app for meeting new people, on the web, Android and iOS, where filtering by gender or region costs Gems. Trust Meet is a free, India-first alternative for adults with video, voice-only and text-only chat, free matching by language and up to five interests, and cameras that turn on only after both people accept.",
    about: [
      "Azar describes itself as a global video chat platform for meeting new people. Its site says it is not purely random: a recommendation algorithm learns who you enjoyed talking to. It lists a MatchBlur feature that blurs the other person's screen when something seems wrong, and one-tap reporting.",
      "On its website, Azar says many features are free, while choosing who you meet by gender or region uses Gems, its paid currency.",
      "Trust Meet suits people in India who want to choose who they meet without paying for it, and who sometimes prefer voice or text over video.",
    ],
    rows: [
      { feature: "Video chat with new people", us: ours.video, them: "Video chat" },
      { feature: "Where it works", us: ours.app, them: "Website plus Android and iOS apps" },
      { feature: "Choose who you meet", us: "Free matching by language and up to five interests; gender and region filters with a paid pass or Plus", them: "Interest-based matches; gender and region filters use paid Gems" },
      { feature: "Price", us: ours.price, them: "Free features, with paid Gems" },
      { feature: "Camera consent", us: ours.consent, them: notStated },
      { feature: "Safety tools", us: ours.safety, them: "MatchBlur and one-tap reporting" },
      { feature: "Communities", us: ours.community, them: notStated },
    ],
    reasons: [
      "Language and interest matching is free, with no coins or gems.",
      "Talk by voice or text when you would rather not be on camera.",
      "Built for India: find people who speak your language.",
      "Runs in the browser, so there is nothing to install.",
    ],
    faqs: [
      { q: "Is there a free alternative to Azar?", a: "Yes. Trust Meet is free random video, voice and text chat for adults in India, and matching by language and interests costs nothing." },
      { q: "Do I need to pay to choose who I meet on Trust Meet?", a: "Not for language or interests: matching by language and up to five shared interests is free. Gender and region filters need a paid pass or Plus." },
      { q: "Can I use Trust Meet without showing my face?", a: "Yes. Choose voice-only or text-only before you connect." },
      { q: "Does Trust Meet have an app like Azar?", a: "Trust Meet runs in the browser on phones and computers, so you can use it without installing an app." },
    ],
  },
  emeraldchat: {
    slug: "emeraldchat",
    name: "Emerald Chat",
    checked: "7 December 2026",
    checkedIso: "2026-12-07",
    title: "Emerald Chat alternative in India: Trust Meet vs Emerald Chat",
    description: "Compare Trust Meet and Emerald Chat. Trust Meet is free random video, voice and text chat for adults in India, with free language matching, camera consent and communities.",
    answer: "Emerald Chat is an anonymous text and random video chat site that calls itself an Omegle alternative, with free interest matching and paid gender, country and language filters. Trust Meet is a free, India-first alternative for adults that adds voice-only chat, free language matching, an 18+ check on every account and cameras that turn on only after both people accept.",
    about: [
      "Emerald Chat describes itself as an Omegle alternative for random video chat, with one-to-one text and video, group channels and interest matching. Its site says it uses AI and human moderation, lets you block and report, and that it has phone apps as well as the website.",
      "According to its homepage, gender, country and language filters are part of a paid subscription.",
      "Trust Meet is built for India, so matching on language, which matters most here, is free.",
    ],
    rows: [
      { feature: "Random chat", us: ours.video, them: "Text and video" },
      { feature: "Where it works", us: ours.app, them: "Website plus phone apps" },
      { feature: "Language filter", us: "Free", them: "Paid subscription" },
      { feature: "Gender and country filters", us: "Gender and region with a paid pass or Plus", them: "Paid subscription" },
      { feature: "Interest matching", us: "Free, up to five interests", them: "Free" },
      { feature: "Voice-only chat", us: "Yes", them: notStated },
      { feature: "Camera consent", us: ours.consent, them: notStated },
      { feature: "Safety tools", us: ours.safety, them: "AI and human moderation, block and report" },
      { feature: "Age check", us: ours.age, them: notStated },
    ],
    reasons: [
      "Match by language for free, so you meet people you can actually talk to.",
      "Voice-only mode for when you would rather not use your camera.",
      "Communities for cricket, coding, UPSC prep and more, with live lounges.",
      "No surprise cameras: video starts only when both people accept.",
    ],
    faqs: [
      { q: "Is there an Emerald Chat alternative in India?", a: "Yes. Trust Meet is a free, India-first random chat for adults with video, voice and text, free language and interest matching, and blocking and reporting in every call." },
      { q: "Is language matching free on Trust Meet?", a: "Yes. Matching by language and up to five interests is free. Gender and region filters need a paid pass or Plus." },
      { q: "Does Trust Meet have voice-only chat?", a: "Yes. Choose voice-only, video or text before you connect." },
      { q: "Is Trust Meet only for adults?", a: "Yes. Every account completes an 18+ date-of-birth check before its first call." },
    ],
  },
  monkey: {
    slug: "monkey",
    name: "Monkey",
    checked: "7 December 2026",
    checkedIso: "2026-12-07",
    title: "Monkey app alternative in India: Trust Meet vs Monkey",
    description: "Compare Trust Meet and Monkey. Trust Meet is free random video, voice and text chat for adults in India, with language and interest matching and camera consent.",
    answer: "Monkey is an 18+ random video and text chat with a website and an Android app, and its site says iPhone users use the web version. Trust Meet is a free, India-first alternative for adults with video, voice-only and text-only chat, matching by language and up to five interests, and cameras that turn on only after both people accept.",
    about: [
      "Monkey describes itself as a random video chat and Omegle alternative with live video and text. Its site says it is for people aged 18 and over, uses AI-assisted moderation of live video, and lets you report and block during or after a match.",
      "Its homepage does not describe filters for choosing who you meet.",
      "Trust Meet suits people who want some say in who they meet, by language and interests, and who sometimes prefer voice over video.",
    ],
    rows: [
      { feature: "Random chat", us: ours.video, them: "Live video and text" },
      { feature: "Where it works", us: ours.app, them: "Website and Android app; iPhone via the website" },
      { feature: "Age requirement", us: ours.age, them: "18+ required" },
      { feature: "Choose who you meet", us: ours.match, them: notStated },
      { feature: "Voice-only chat", us: "Yes", them: notStated },
      { feature: "Camera consent", us: ours.consent, them: notStated },
      { feature: "Safety tools", us: ours.safety, them: "AI-assisted moderation, report and block" },
      { feature: "Communities", us: ours.community, them: notStated },
    ],
    reasons: [
      "Match by language and interests instead of pure chance.",
      "Talk by voice or text when you would rather not be on camera.",
      "Works the same on iPhone, Android and computers, in the browser.",
      "Communities let you meet the same people again.",
    ],
    faqs: [
      { q: "Is there an app like Monkey in India?", a: "Trust Meet is a free, India-first alternative for adults: random video, voice and text chat in the browser, with language and interest matching." },
      { q: "Does Trust Meet work on iPhone?", a: "Yes. Trust Meet runs in Safari and other browsers on iPhone, Android and computers." },
      { q: "Can I choose who I meet on Trust Meet?", a: "You can match by language and up to five shared interests for free." },
      { q: "Is Trust Meet for adults only?", a: "Yes. Every account completes an 18+ date-of-birth check before its first call." },
    ],
  },
  chitchat: {
    slug: "chitchat",
    name: "Chitchat",
    checked: "7 December 2026",
    checkedIso: "2026-12-07",
    title: "Chitchat alternative in India: Trust Meet vs Chitchat.gg",
    description: "Compare Trust Meet and Chitchat.gg. Trust Meet is free random video, voice and text chat for adults in India, with voice-only mode, language matching and communities.",
    answer: "Chitchat.gg is a moderated, 18+ random text and video chat that runs in the browser, free and ad-free with optional paid extras. Trust Meet is a free, India-first alternative for adults that adds voice-only chat, matching by language, interest communities with live lounges, and cameras that turn on only after both people accept.",
    about: [
      "Chitchat describes itself as a moderated Omegle alternative for one-to-one text and video chat in any browser. Its site says it is for adults only, uses automated and human review around the clock, blurs images by default, and asks accounts that appear to be under 18 to pass a face-based age check. It publishes a transparency report.",
      "Its site says chat is free and ad-free, with optional subscriptions and coins for extras, and offers interest and region filters and a self-declared gender preference.",
      "Trust Meet is built for India: voice-only conversations, matching on the language you speak, and communities where you can find people again.",
    ],
    rows: [
      { feature: "Random chat", us: ours.video, them: "Text and video" },
      { feature: "Where it works", us: ours.app, them: "Any browser, no download" },
      { feature: "Voice-only chat", us: "Yes", them: notStated },
      { feature: "Language matching", us: "Yes, free", them: notStated },
      { feature: "Interest matching", us: "Yes, up to five interests", them: "Interest and region filters" },
      { feature: "Age check", us: ours.age, them: "18+ only; face-based age check for accounts that appear under 18" },
      { feature: "Safety tools", us: ours.safety, them: "Automated and 24/7 human review, image blurring, report button" },
      { feature: "Communities", us: ours.community, them: notStated },
      { feature: "Price", us: ours.price, them: "Free and ad-free, with optional subscriptions and coins" },
    ],
    reasons: [
      "Voice-only mode for conversations without a camera.",
      "Match on the language you speak, from English and Hindi to regional languages.",
      "Communities for cricket, coding, UPSC prep and more, with live lounges.",
      "Made for India, with Indian pricing in rupees.",
    ],
    faqs: [
      { q: "Is there a Chitchat alternative in India?", a: "Yes. Trust Meet is a free, India-first random chat for adults with video, voice and text, and matching by language and interests." },
      { q: "Does Trust Meet have voice chat?", a: "Yes. Choose voice-only, video or text before you connect." },
      { q: "Can I match by language on Trust Meet?", a: "Yes. Pick your language and Trust Meet looks for people who speak it." },
      { q: "Is Trust Meet free?", a: "Yes. Chat, communities and private rooms are free. An optional Plus plan removes ads." },
    ],
  },
};

/** Slugs of the other comparisons, for links between them. */
export const otherRivals = (slug: string) => Object.values(rivals).filter(rival => rival.slug !== slug);

export const hubFaqs: Faq[] = [
  { q: "What are the best random video chat sites in India?", a: "Trust Meet is a free, India-first option for adults with video, voice and text chat, an 18+ check, camera consent and free language and interest matching. OmeTV is a worldwide free video chat with apps. Azar is a global video chat app with paid Gems for gender and region filters. Emerald Chat, Monkey and Chitchat offer random text and video chat. OpenTalk is a mobile app known for voice calls to practise English. Omegle closed in November 2023." },
  { q: "Which random chat sites let you match by language for free?", a: "Trust Meet matches by language and up to five interests on its free plan. On some other services, such as Emerald Chat, the language filter is part of a paid subscription, according to its site." },
  { q: "Which Omegle alternative is safe?", a: "Look for an age check, camera consent, blocking and reporting in every call, and a real moderation team. Trust Meet has all four." },
  { q: "Is there a free Omegle alternative without an app?", a: "Yes. Trust Meet runs in the browser on phones and computers and is free to use." },
];
