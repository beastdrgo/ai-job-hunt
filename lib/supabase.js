import { createClient } from "@supabase/supabase-js";

// Public values: they ship to the browser anyway. Row-level security in Supabase protects the data.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://apffhkjymfbcomfcxore.supabase.co";
const key = process.env.NEXT_PUBLIC_SUPABASE_KEY || "sb_publishable_yxu6Zeeepkiv2xgf3DGmtA_QNwkzSYU";

export const configured = Boolean(url && key);

export const supabase = configured
  ? createClient(url, key, { auth: { persistSession: true, detectSessionInUrl: true, flowType: "pkce" } })
  : null;

export const OWNER_EMAIL = (process.env.NEXT_PUBLIC_OWNER_EMAIL || "").toLowerCase();
