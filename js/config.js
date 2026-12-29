import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm";

// Paste your Supabase project credentials from:
// Supabase Dashboard -> Project Settings -> API
export const SUPABASE_URL = "https://hnbynqnflohretafiblg.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_xOXzD2sWStzbwgOy22TO3w_mpErXtyq";

export const isConfigured =
    SUPABASE_URL.startsWith("https://") &&
    !SUPABASE_URL.includes("YOUR_PROJECT_REF") &&
    Boolean(SUPABASE_ANON_KEY) &&
    !SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_");

export const supabase = isConfigured
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
          auth: {
              persistSession: true,
              autoRefreshToken: true
          }
      })
    : null;
