import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.117.2';
import webpush from 'npm:web-push@3.6.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

type PushSubscriptionRow = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

const getString = (value: unknown) => typeof value === 'string' ? value.trim() : '';

const isSupportedPushEndpoint = (endpoint: string) => {
  try {
    const url = new URL(endpoint);
    const host = url.hostname.toLowerCase();
    const trustedHost = host === 'fcm.googleapis.com'
      || host === 'updates.push.services.mozilla.com'
      || host === 'web.push.apple.com'
      || host.endsWith('.push.apple.com')
      || host.endsWith('.notify.windows.com');
    return url.protocol === 'https:' && (!url.port || url.port === '443') && trustedHost;
  } catch {
    return false;
  }
};

const sendPush = async (
  adminClient: SupabaseClient,
  recipientId: string,
  notification: { title: string; body: string; url: string },
  publicKey: string,
  privateKey: string,
  subject: string
) => {
  const { data: subscriptions, error } = await adminClient
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', recipientId);
  if (error) throw new Error(`Could not load notification subscriptions: ${error.message}`);
  if (!Array.isArray(subscriptions)) throw new Error('Notification subscriptions returned an invalid response.');
  if (!subscriptions.length) return 0;

  const validSubscriptions: PushSubscriptionRow[] = [];
  const invalidIds: string[] = [];
  for (const subscription of subscriptions as PushSubscriptionRow[]) {
    if (isSupportedPushEndpoint(subscription.endpoint)) validSubscriptions.push(subscription);
    else invalidIds.push(subscription.id);
  }
  if (invalidIds.length) {
    const { error: deleteError } = await adminClient.from('push_subscriptions').delete().in('id', invalidIds);
    if (deleteError) throw new Error(`Could not remove invalid notification subscriptions: ${deleteError.message}`);
  }
  if (!validSubscriptions.length) return 0;

  webpush.setVapidDetails(subject, publicKey, privateKey);
  const expiredIds: string[] = [];
  const results = await Promise.allSettled(validSubscriptions.map(async (subscription) => {
    try {
      await webpush.sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth }
      }, JSON.stringify(notification));
      return true;
    } catch (error) {
      const statusCode = typeof error === 'object' && error !== null && 'statusCode' in error
        ? Number(error.statusCode)
        : 0;
      if (statusCode === 404 || statusCode === 410) {
        expiredIds.push(subscription.id);
        return false;
      }
      throw error;
    }
  }));
  if (expiredIds.length) {
    const { error: deleteError } = await adminClient.from('push_subscriptions').delete().in('id', expiredIds);
    if (deleteError) throw new Error(`Could not remove expired notification subscriptions: ${deleteError.message}`);
  }
  if (results.some((result) => result.status === 'rejected')) {
    throw new Error('One or more push notifications could not be delivered.');
  }
  return results.filter((result) => result.status === 'fulfilled' && result.value).length;
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ error: 'The request body must be an object.' }, 400);
    }
    const payload = body as Record<string, unknown>;
    const action = getString(payload.action);
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const publicKey = Deno.env.get('VAPID_PUBLIC_KEY');
    const privateKey = Deno.env.get('VAPID_PRIVATE_KEY');
    const subject = Deno.env.get('VAPID_SUBJECT') || 'mailto:oncharigroup@gmail.com';

    if (action === 'config') {
      if (!publicKey) return jsonResponse({ error: 'Push notifications are not configured on the server yet.' }, 503);
      return jsonResponse({ publicKey });
    }
    if (action !== 'notify') return jsonResponse({ error: 'Choose a supported notification action.' }, 400);
    if (!supabaseUrl || !anonKey || !serviceRoleKey || !publicKey || !privateKey) {
      return jsonResponse({ error: 'Push notifications are missing required server configuration.' }, 503);
    }

    const authorization = request.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return jsonResponse({ error: 'Sign in as staff to send notifications.' }, 401);
    const token = authorization.slice('Bearer '.length);
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: userData, error: userError } = await userClient.auth.getUser(token);
    if (userError || !userData.user) return jsonResponse({ error: 'Your sign-in could not be verified.' }, 401);

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: profile, error: profileError } = await adminClient
      .from('profiles')
      .select('role')
      .eq('id', userData.user.id)
      .maybeSingle();
    if (profileError) return jsonResponse({ error: `Could not verify staff access: ${profileError.message}` }, 403);
    if (!profile || !['staff', 'owner'].includes(profile.role)) {
      return jsonResponse({ error: 'Staff access is required to send notifications.' }, 403);
    }

    const event = getString(payload.event);
    const recordId = getString(payload.recordId);
    let recipientId = '';
    let notification: { title: string; body: string; url: string };
    if (event === 'contact_reply') {
      const { data, error } = await adminClient
        .from('contact_messages')
        .select('user_id, sender_id, sender_role')
        .eq('id', recordId)
        .maybeSingle();
      if (error) return jsonResponse({ error: `Could not verify the contact reply: ${error.message}` }, 500);
      if (!data || data.sender_role !== 'staff' || data.sender_id !== userData.user.id) {
        return jsonResponse({ error: 'The contact reply could not be verified.' }, 403);
      }
      recipientId = data.user_id;
      notification = {
        title: 'Onchari Group Support',
        body: 'You have a new message from our support team.',
        url: '/account.html'
      };
    } else if (event === 'booking_reply') {
      const { data, error } = await adminClient
        .from('booking_messages')
        .select('owner_id, sender_id, sender_role')
        .eq('id', recordId)
        .maybeSingle();
      if (error) return jsonResponse({ error: `Could not verify the project reply: ${error.message}` }, 500);
      if (!data || data.sender_role !== 'staff' || data.sender_id !== userData.user.id) {
        return jsonResponse({ error: 'The project reply could not be verified.' }, 403);
      }
      recipientId = data.owner_id;
      notification = {
        title: 'Onchari Group Support',
        body: 'You have a new update in your project conversation.',
        url: '/account.html'
      };
    } else if (event === 'booking_status') {
      const requestedStatus = getString(payload.status);
      const { data, error } = await adminClient
        .from('bookings')
        .select('owner_id, status')
        .eq('id', recordId)
        .maybeSingle();
      if (error) return jsonResponse({ error: `Could not verify the booking update: ${error.message}` }, 500);
      if (!data || data.status !== requestedStatus) {
        return jsonResponse({ error: 'The booking update could not be verified.' }, 403);
      }
      recipientId = data.owner_id;
      notification = {
        title: 'Onchari Group project update',
        body: 'Your project booking has an update. Sign in to view the details.',
        url: '/account.html'
      };
    } else {
      return jsonResponse({ error: 'Choose a supported notification event.' }, 400);
    }

    const sent = await sendPush(adminClient, recipientId, notification, publicKey, privateKey, subject);
    return jsonResponse({ sent });
  } catch (error) {
    return jsonResponse({
      error: error instanceof Error ? error.message : 'The notification could not be sent.'
    }, 500);
  }
});
