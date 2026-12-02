// Comparison pages for people searching for alternatives to other random chat services.
// Keep every statement about another service factual and checkable, and date it. Never claim
// anything about a rival that its own site or app listing does not say. Names are trademarks of
// their owners and are used only to identify those services.

export const checkedOn = "2 December 2026";

export type Row = { feature: string; us: string; them: string };
export type Faq = { q: string; a: string };
export type Rival = {
  slug: string;
  name: string;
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
  price: "Free. Optional Plus plan removes ads",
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
};

export const hubFaqs: Faq[] = [
  { q: "What are the best random video chat sites in India?", a: "Trust Meet is a free, India-first option for adults with video, voice and text chat, an 18+ check, camera consent and interest matching. OmeTV is a worldwide free video chat with apps. OpenTalk is a mobile app known for voice calls to practise English. Omegle closed in November 2023." },
  { q: "Which Omegle alternative is safe?", a: "Look for an age check, camera consent, blocking and reporting in every call, and a real moderation team. Trust Meet has all four." },
  { q: "Is there a free Omegle alternative without an app?", a: "Yes. Trust Meet runs in the browser on phones and computers and is free to use." },
];
