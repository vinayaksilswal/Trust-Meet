import { rivals } from "@/lib/compare";
import { site } from "@/lib/site";

// A plain-text summary for AI assistants and answer engines (the llms.txt convention).
export const dynamic = "force-static";

export function GET() {
  const base = site.url ?? "";
  const body = `# ${site.name}

> ${site.description}

${site.name} is a free web app for adults (18+) in India to meet new people in one-to-one random video, voice or text conversations. It runs in the browser on phones and computers with nothing to install.

## Key facts
- Free: random video, voice and text chat, interest communities and private rooms. An optional Plus plan (₹${site.plusPrice} a month) removes ads.
- Every account completes an 18+ date-of-birth check before its first call.
- Camera and microphone stay off until both people accept the conversation.
- Block and report in every call; reports are reviewed by a moderation team.
- Matching by language and up to five shared interests.
- Communities for interests such as cricket, coding, UPSC exams, music and English speaking practice, with posts, live voice and video lounges, and member matching.

## Pages
- [Start a chat](${base}/connect): random video, voice or text chat
- [Communities](${base}/communities): interest groups with posts and live lounges
- [Plans](${base}/pricing): free and Plus
- [Safety Center](${base}/safety): safety tools and how reporting works
- [Community Guidelines](${base}/guidelines)
- [About](${base}/about)

## Comparisons
- [Omegle alternatives in India](${base}/alternatives)
${Object.values(rivals).map(rival => `- [${site.name} vs ${rival.name}](${base}/vs/${rival.slug}): ${rival.answer.split(". ")[0]}.`).join("\n")}
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
