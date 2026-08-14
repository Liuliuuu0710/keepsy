import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Keepsy Case Study · AI 私人知识收件箱",
  description: "从碎片收藏到可检索知识：Keepsy 的产品设计、AI 工作流、系统架构与隐私策略。",
};

export default function CaseStudyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
