// D1 is optional on the Supabase deployment. Keep Worker types out of the browser DOM.
declare module "cloudflare:workers" {
  export const env: { DB?: import("@cloudflare/workers-types").D1Database };
}
