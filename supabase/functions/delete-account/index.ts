// Deletes the signed-in caller's account (PRD AC-16). Needs the admin key, so it runs here and not
// in the app. Deploy with: npx supabase functions deploy delete-account
import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // Only ever the caller's own account: the user comes from their access token, never from the body.
  const token = req.headers.get('Authorization')?.replace(/^Bearer /, '');
  const { data, error } = token ? await admin.auth.getUser(token) : { data: { user: null }, error: null };
  if (error || !data.user) return new Response('Unauthorized', { status: 401 });

  const cleared = await admin.rpc('delete_account_data', { p_user: data.user.id });
  if (cleared.error) {
    console.error('delete_account_data', cleared.error.message);
    return new Response('Could not delete data', { status: 500 });
  }
  const deleted = await admin.auth.admin.deleteUser(data.user.id);
  if (deleted.error) {
    console.error('deleteUser', deleted.error.message);
    return new Response('Could not delete account', { status: 500 });
  }
  return new Response(null, { status: 204 });
});
