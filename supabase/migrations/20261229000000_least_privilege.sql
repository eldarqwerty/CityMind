-- Supabase grants these to signed-in users by default. TRUNCATE ignores Row Level Security, so nobody needs it here.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
