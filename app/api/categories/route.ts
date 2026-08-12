import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { categoryDefinitions, categoryExclusions, savedItems } from "../../../db/schema";
import { getChatGPTUser } from "../../chatgpt-auth";

export const DEFAULT_CATEGORIES = ["工作", "学习", "生活", "健康", "美妆", "学术", "心理"];

async function ownerEmail() {
  const user = await getChatGPTUser();
  return user?.email || null;
}

export async function GET() {
  try {
    const email = await ownerEmail();
    if (!email) return Response.json({ categories: DEFAULT_CATEGORIES, demo: true });
    const custom = await getDb().select().from(categoryDefinitions).where(eq(categoryDefinitions.ownerEmail, email)).orderBy(asc(categoryDefinitions.createdAt));
    const excluded = await getDb().select().from(categoryExclusions).where(eq(categoryExclusions.ownerEmail, email));
    const excludedNames = new Set(excluded.map(item => item.name));
    return Response.json({ categories: [...DEFAULT_CATEGORIES, ...custom.map(item => item.name).filter(name => !DEFAULT_CATEGORIES.includes(name))].filter(name => !excludedNames.has(name)) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "读取类别失败" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const email = await ownerEmail();
    if (!email) return Response.json({ error: "请先登录后再新增类别" }, { status: 401 });
    const body = await request.json() as { name?: string };
    const name = body.name?.trim().slice(0, 30);
    if (!name) return Response.json({ error: "请输入类别名称" }, { status: 400 });
    await getDb().delete(categoryExclusions).where(and(eq(categoryExclusions.ownerEmail, email), eq(categoryExclusions.name, name)));
    if (!DEFAULT_CATEGORIES.includes(name)) {
      const exists = await getDb().select().from(categoryDefinitions).where(and(eq(categoryDefinitions.ownerEmail, email), eq(categoryDefinitions.name, name))).limit(1);
      if (!exists[0]) await getDb().insert(categoryDefinitions).values({ ownerEmail: email, name });
    }
    return Response.json({ name }, { status: 201 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "新增类别失败" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const email = await ownerEmail();
    if (!email) return Response.json({ error: "请先登录后再删除类别" }, { status: 401 });
    const body = await request.json() as { name?: string };
    const name = body.name?.trim().slice(0, 30);
    if (!name) return Response.json({ error: "请选择要删除的大类" }, { status: 400 });

    const custom = await getDb().select().from(categoryDefinitions).where(eq(categoryDefinitions.ownerEmail, email)).orderBy(asc(categoryDefinitions.createdAt));
    const excluded = await getDb().select().from(categoryExclusions).where(eq(categoryExclusions.ownerEmail, email));
    const excludedNames = new Set(excluded.map(item => item.name));
    const available = [...DEFAULT_CATEGORIES, ...custom.map(item => item.name).filter(item => !DEFAULT_CATEGORIES.includes(item))]
      .filter(item => !excludedNames.has(item));
    if (!available.includes(name)) return Response.json({ error: "这个大类已经不存在" }, { status: 404 });
    if (available.length <= 1) return Response.json({ error: "至少需要保留一个大类" }, { status: 400 });

    const fallback = available.find(item => item !== name && item === "生活") || available.find(item => item !== name)!;
    await getDb().update(savedItems).set({ category: fallback }).where(and(eq(savedItems.ownerEmail, email), eq(savedItems.category, name)));
    await getDb().delete(categoryDefinitions).where(and(eq(categoryDefinitions.ownerEmail, email), eq(categoryDefinitions.name, name)));
    if (DEFAULT_CATEGORIES.includes(name)) {
      const exists = await getDb().select().from(categoryExclusions).where(and(eq(categoryExclusions.ownerEmail, email), eq(categoryExclusions.name, name))).limit(1);
      if (!exists[0]) await getDb().insert(categoryExclusions).values({ ownerEmail: email, name });
    }
    return Response.json({ deleted: true, name, fallback });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "删除类别失败" }, { status: 400 });
  }
}
