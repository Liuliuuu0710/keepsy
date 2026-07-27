import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { categoryDefinitions } from "../../../db/schema";
import { getChatGPTUser } from "../../chatgpt-auth";

export const DEFAULT_CATEGORIES = ["工作", "学习", "生活", "健康", "美妆", "学术", "心理"];

async function ownerEmail() {
  const user = await getChatGPTUser();
  return user?.email || "local-preview@shiji.app";
}

export async function GET() {
  try {
    const email = await ownerEmail();
    const custom = await getDb().select().from(categoryDefinitions).where(eq(categoryDefinitions.ownerEmail, email)).orderBy(asc(categoryDefinitions.createdAt));
    return Response.json({ categories: [...DEFAULT_CATEGORIES, ...custom.map(item => item.name).filter(name => !DEFAULT_CATEGORIES.includes(name))] });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "读取类别失败" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const email = await ownerEmail();
    const body = await request.json() as { name?: string };
    const name = body.name?.trim().slice(0, 30);
    if (!name) return Response.json({ error: "请输入类别名称" }, { status: 400 });
    if (!DEFAULT_CATEGORIES.includes(name)) {
      const exists = await getDb().select().from(categoryDefinitions).where(and(eq(categoryDefinitions.ownerEmail, email), eq(categoryDefinitions.name, name))).limit(1);
      if (!exists[0]) await getDb().insert(categoryDefinitions).values({ ownerEmail: email, name });
    }
    return Response.json({ name }, { status: 201 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "新增类别失败" }, { status: 400 });
  }
}
