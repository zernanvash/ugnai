// Resolve the server-verified Supabase identity used by local profiles.
export async function verifiedAccount(authorization) {
  const base = process.env.SUPABASE_URL;
  const apikey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!base || !apikey || !authorization?.startsWith("Bearer ")) return null;
  const result = await fetch(base + "/auth/v1/user", {
    headers: { authorization, apikey },
    cache: "no-store",
  });
  if (!result.ok) return null;
  const user = await result.json();
  return user?.id ? base + "/" + user.id : null;
}
