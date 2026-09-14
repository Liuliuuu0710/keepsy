import { getSupabaseRequest } from "../../../lib/supabase-server";

export async function GET(request: Request) {
  const context = await getSupabaseRequest(request);
  const email = context?.email || null;
  return Response.json({
    ai: Boolean(process.env.OPENAI_API_KEY), cloud: true, extractor: true,
    authenticated: Boolean(context),
    user: context ? { displayName: context.user.user_metadata?.full_name || email?.split("@")[0] || "我的 Keepsy", email } : null,
  });
}
