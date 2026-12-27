import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Cliente de Supabase. Es null si faltan las variables: la app sigue andando solo con datos locales. */
export const supabase = url && key ? createClient(url, key) : null;
export const hayNube = !!supabase;
