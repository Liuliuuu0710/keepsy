export async function GET() {
  return Response.json({ ai: Boolean(process.env.OPENAI_API_KEY), cloud: true, extractor: true });
}
