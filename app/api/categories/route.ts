import { getSupabaseRequest } from "../../../lib/supabase-server";

export const DEFAULT_CATEGORIES = ["工作", "学习", "生活", "健康", "美妆", "学术", "心理"];

async function categoryState(request: Request) {
  const context = await getSupabaseRequest(request);
  if (!context) return null;
  const [{ data: custom, error: customError }, { data: excluded, error: excludedError }] = await Promise.all([
    context.supabase.from("category_definitions").select("name").order("created_at"),
    context.supabase.from("category_exclusions").select("name"),
  ]);
  if (customError || excludedError) throw customError || excludedError;
  const excludedNames = new Set((excluded || []).map(item => item.name));
  const categories = [...DEFAULT_CATEGORIES, ...(custom || []).map(item => item.name).filter(name => !DEFAULT_CATEGORIES.includes(name))].filter(name => !excludedNames.has(name));
  return { ...context, categories };
}

export async function GET(request: Request) {
  try {
    const state = await categoryState(request);
    if (!state) return Response.json({ categories: DEFAULT_CATEGORIES, demo: true });
    return Response.json({ categories: state.categories });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "读取类别失败" }, { status: 500 }); }
}

export async function POST(request: Request) {
  try {
    const context = await getSupabaseRequest(request);
    if (!context) return Response.json({ error: "请先登录后再新增类别" }, { status: 401 });
    const body = await request.json() as { name?: string };
    const name = body.name?.trim().slice(0, 30);
    if (!name) return Response.json({ error: "请输入类别名称" }, { status: 400 });
    await context.supabase.from("category_exclusions").delete().eq("name", name);
    if (!DEFAULT_CATEGORIES.includes(name)) {
      const { error } = await context.supabase.from("category_definitions").upsert({ user_id: context.user.id, name }, { onConflict: "user_id,name" });
      if (error) throw error;
    }
    return Response.json({ name }, { status: 201 });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "新增类别失败" }, { status: 400 }); }
}

export async function DELETE(request: Request) {
  try {
    const state = await categoryState(request);
    if (!state) return Response.json({ error: "请先登录后再删除类别" }, { status: 401 });
    const body = await request.json() as { name?: string };
    const name = body.name?.trim().slice(0, 30);
    if (!name) return Response.json({ error: "请选择要删除的大类" }, { status: 400 });
    if (!state.categories.includes(name)) return Response.json({ error: "这个大类已经不存在" }, { status: 404 });
    if (state.categories.length <= 1) return Response.json({ error: "至少需要保留一个大类" }, { status: 400 });
    const fallback = state.categories.find(item => item !== name && item === "生活") || state.categories.find(item => item !== name)!;
    const { error: moveError } = await state.supabase.from("saved_items").update({ category: fallback }).eq("category", name);
    if (moveError) throw moveError;
    await state.supabase.from("category_definitions").delete().eq("name", name);
    if (DEFAULT_CATEGORIES.includes(name)) {
      const { error } = await state.supabase.from("category_exclusions").upsert({ user_id: state.user.id, name }, { onConflict: "user_id,name" });
      if (error) throw error;
    }
    return Response.json({ deleted: true, name, fallback });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "删除类别失败" }, { status: 400 }); }
}
