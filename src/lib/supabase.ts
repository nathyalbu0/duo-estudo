import { createClient } from "@supabase/supabase-js";

/**
 * Cliente Supabase da plataforma (auth e-mail/senha + Postgres + Realtime).
 * Lê as credenciais de import.meta.env quando existirem (deploy na Vercel);
 * senão usa direto a URL e a chave anon (JWT) públicas do projeto da dupla,
 * para o preview funcionar mesmo sem variáveis de ambiente configuradas.
 */
// O `?.` é necessário: neste bundler import.meta.env pode ser undefined, e o
// acesso direto derrubaria a página antes de cair no fallback.
const supabaseUrl = import.meta.env?.VITE_SUPABASE_URL || "https://cqihzjyjxmursikekjdx.supabase.co";
const supabaseAnonKey =
  import.meta.env?.VITE_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNxaWh6anlqeG11cnNpa2VramR4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNzE0MjcsImV4cCI6MjExMjg0NzQyN30.-mbhuvDmDxghmEv9UZCI0aJ3-TOUiKi1kSUxxEt8HZ8";

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
