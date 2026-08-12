import { getChatGPTUser } from "../../chatgpt-auth";

export async function GET() {
  const user = await getChatGPTUser();
  return Response.json({
    ai: Boolean(process.env.OPENAI_API_KEY), cloud: true, extractor: true,
    authenticated: Boolean(user),
    user: user ? { displayName: user.displayName, email: user.email } : null,
  });
}
