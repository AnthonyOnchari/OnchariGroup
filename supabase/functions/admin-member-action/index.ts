import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.117.2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

const userIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const posterPathPattern = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/poster\.png$/i;
const photoPathPattern = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[1-6]\.jpg$/i;
const permanentBanDuration = '876000h';

type AccountState = {
  role: string;
  account_status: string;
  suspended_until: string | null;
  email: string | null;
};

type StorageObject = {
  bucket_id: string;
  name: string;
};

const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });

const getText = (value: unknown) => typeof value === 'string' ? value.trim() : '';

const getAccountState = async (client: SupabaseClient, userId: string): Promise<AccountState> => {
  const { data, error } = await client.rpc('owner_get_member_admin_state', { p_user_id: userId });
  if (error) throw new Error(`Could not verify the target account: ${error.message}`);
  const state = Array.isArray(data) ? data[0] : null;
  if (
    !state ||
    typeof state.role !== 'string' ||
    typeof state.account_status !== 'string' ||
    (state.suspended_until !== null && typeof state.suspended_until !== 'string') ||
    (state.email !== null && typeof state.email !== 'string')
  ) {
    throw new Error('Member not found or owner accounts cannot be changed.');
  }
  return {
    role: state.role,
    account_status: state.account_status,
    suspended_until: state.suspended_until,
    email: state.email
  };
};

const getRestorableStatus = (target: AccountState) => {
  if (target.account_status === 'banned') {
    return { status: 'banned', suspendedUntil: null };
  }
  if (
    target.account_status === 'suspended' &&
    target.suspended_until &&
    new Date(target.suspended_until).getTime() > Date.now()
  ) {
    return { status: 'suspended', suspendedUntil: target.suspended_until };
  }
  return { status: 'active', suspendedUntil: null };
};

const restoreAccountStatus = async (client: SupabaseClient, userId: string, target: AccountState) => {
  const previous = getRestorableStatus(target);
  return client.rpc('owner_set_member_moderation', {
    p_user_id: userId,
    p_status: previous.status,
    p_reason: 'Automatic rollback because the sign-in restriction could not be applied.',
    p_suspended_until: previous.suspendedUntil
  });
};

const getObjectsForUser = async (client: SupabaseClient, userId: string): Promise<StorageObject[]> => {
  const objects: StorageObject[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.rpc('owner_list_user_storage_objects', {
      p_user_id: userId,
      p_limit: pageSize,
      p_offset: offset
    });
    if (error) throw new Error(`Could not list the account's stored files: ${error.message}`);
    if (!Array.isArray(data)) throw new Error('The storage listing returned an invalid response.');
    objects.push(...data);
    if (data.length < pageSize) return objects;
  }
};

const removeStorageObjects = async (client: SupabaseClient, objects: StorageObject[]) => {
  const byBucket = new Map<string, string[]>();
  for (const object of objects) {
    if (!object || !/^[a-z0-9_-]+$/i.test(object.bucket_id) || typeof object.name !== 'string' || !object.name) {
      throw new Error('The storage listing contained an invalid object reference.');
    }
    const paths = byBucket.get(object.bucket_id) || [];
    paths.push(object.name);
    byBucket.set(object.bucket_id, paths);
  }
  for (const [bucket, paths] of byBucket) {
    for (let index = 0; index < paths.length; index += 100) {
      const { error } = await client.storage.from(bucket).remove(paths.slice(index, index + 100));
      if (error) throw new Error(`Could not remove stored files from ${bucket}: ${error.message}`);
    }
  }
};

const applyModeration = async (
  userClient: SupabaseClient,
  adminClient: SupabaseClient,
  body: Record<string, unknown>
) => {
  const userId = getText(body.userId);
  const action = getText(body.action);
  const reason = getText(body.reason);
  if (!userIdPattern.test(userId)) throw new Error('Choose a valid member account.');
  if (!['suspend', 'ban', 'restore'].includes(action)) throw new Error('Choose a valid moderation action.');
  if (reason.length < 1 || reason.length > 1000) throw new Error('Enter a reason of 1 to 1000 characters.');

  const target = await getAccountState(userClient, userId);
  let nextStatus: string;
  let banDuration: string;
  let suspendedUntil: string | null = null;
  if (action === 'suspend') {
    const durationHours = body.durationHours;
    if (typeof durationHours !== 'number' || ![24, 168, 720].includes(durationHours)) {
      throw new Error('Choose a suspension duration of 24 hours, 7 days, or 30 days.');
    }
    suspendedUntil = new Date(Date.now() + durationHours * 60 * 60 * 1000).toISOString();
    nextStatus = 'suspended';
    banDuration = `${durationHours}h`;
  } else if (action === 'ban') {
    nextStatus = 'banned';
    banDuration = permanentBanDuration;
  } else {
    nextStatus = 'active';
    banDuration = 'none';
  }

  const { error: moderationError } = await userClient.rpc('owner_set_member_moderation', {
    p_user_id: userId,
    p_status: nextStatus,
    p_reason: reason,
    p_suspended_until: suspendedUntil
  });
  if (moderationError) throw new Error(`Could not save the moderation record: ${moderationError.message}`);

  const { error: authError } = await adminClient.auth.admin.updateUserById(userId, {
    ban_duration: banDuration
  });
  if (authError) {
    const { error: rollbackError } = await restoreAccountStatus(userClient, userId, target);
    if (rollbackError) {
      throw new Error(`The site restriction was saved, but the sign-in restriction failed: ${authError.message}. Automatic rollback also failed: ${rollbackError.message}. The account remains restricted in the site; review the audit history and Auth settings.`);
    }
    throw new Error(`The sign-in restriction could not be updated: ${authError.message}. The previous site access status was restored.`);
  }
  return { success: true, action, userId, status: nextStatus, suspendedUntil };
};

const deleteMember = async (
  userClient: SupabaseClient,
  adminClient: SupabaseClient,
  body: Record<string, unknown>
) => {
  const userId = getText(body.userId);
  const confirmation = getText(body.confirmEmail).toLowerCase();
  if (!userIdPattern.test(userId)) throw new Error('Choose a valid member account.');
  const target = await getAccountState(userClient, userId);
  const expectedConfirmation = target.email?.trim() || userId;
  if (confirmation !== expectedConfirmation.toLowerCase()) {
    throw new Error('Type the member’s exact email address, or account ID if no email is available, to confirm permanent deletion.');
  }

  const { error: auditError } = await userClient.rpc('owner_record_member_deletion_request', { p_user_id: userId });
  if (auditError) throw new Error(`Could not record the deletion request: ${auditError.message}`);

  const { error: moderationError } = await userClient.rpc('owner_set_member_moderation', {
    p_user_id: userId,
    p_status: 'banned',
    p_reason: 'Permanent account deletion requested.',
    p_suspended_until: null
  });
  if (moderationError) throw new Error(`Could not restrict the account before deletion: ${moderationError.message}`);

  const { error: authBanError } = await adminClient.auth.admin.updateUserById(userId, {
    ban_duration: permanentBanDuration
  });
  if (authBanError) {
    const { error: rollbackError } = await restoreAccountStatus(userClient, userId, target);
    const rollbackNotice = rollbackError ? ` Account access remains restricted in the site: ${rollbackError.message}` : ' The previous site access status was restored.';
    throw new Error(`Could not restrict sign-in before deletion: ${authBanError.message}.${rollbackNotice}`);
  }

  let objects: StorageObject[];
  try {
    objects = await getObjectsForUser(userClient, userId);
    await removeStorageObjects(adminClient, objects);
    const { error } = await adminClient.auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);
  } catch (error) {
    const details = error instanceof Error ? error.message : 'Please retry the deletion.';
    throw new Error(`The account is now restricted, but permanent deletion did not complete. Retry deletion or restore access. Details: ${details}`);
  }
  const { error: completedAuditError } = await userClient.rpc('owner_record_member_deletion_completed', {
    p_user_id: userId
  });
  return {
    success: true,
    action: 'delete-member',
    userId,
    removedFiles: objects.length,
    auditWarning: completedAuditError?.message || null
  };
};

const removePoster = async (userClient: SupabaseClient, adminClient: SupabaseClient, body: Record<string, unknown>) => {
  const shareId = getText(body.shareId);
  const reason = getText(body.reason);
  if (!userIdPattern.test(shareId)) throw new Error('Choose a valid poster.');
  if (reason.length > 1000) throw new Error('The removal reason must be 1000 characters or fewer.');

  const { data, error } = await userClient.rpc('owner_remove_christmas_poster', {
    p_share_id: shareId,
    p_reason: reason || null
  });
  if (error) throw new Error(`Could not disable the share link: ${error.message}`);
  const poster = Array.isArray(data) ? data[0] : null;
  if (!poster || !Array.isArray(poster.photo_paths)) {
    throw new Error('The poster removal returned an invalid response.');
  }
  const files: StorageObject[] = [];
  if (poster.poster_path) {
    if (typeof poster.poster_path !== 'string' || !posterPathPattern.test(poster.poster_path)) {
      throw new Error('The saved poster contains an invalid storage path.');
    }
    files.push({ bucket_id: 'christmas-posters', name: poster.poster_path });
  }
  for (const path of poster.photo_paths) {
    if (typeof path !== 'string' || !photoPathPattern.test(path)) {
      throw new Error('The poster contains an invalid photo storage path.');
    }
    files.push({ bucket_id: 'christmas-memories', name: path });
  }
  await removeStorageObjects(adminClient, files);
  return { success: true, action: 'remove-poster', shareId, removedFiles: files.length };
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  try {
    const authorization = request.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return jsonResponse({ error: 'Sign in as an owner to continue.' }, 401);

    const body: unknown = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ error: 'The request body must be an object.' }, 400);
    }
    const payload = body as Record<string, unknown>;
    const action = getText(payload.action);

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse({ error: 'The moderation function is missing required server configuration.' }, 500);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: userData, error: userError } = await userClient.auth.getUser(authorization.slice('Bearer '.length));
    if (userError || !userData.user) return jsonResponse({ error: 'Your sign-in could not be verified.' }, 401);

    const { data: owner, error: ownerError } = await userClient.rpc('is_owner');
    if (ownerError) return jsonResponse({ error: `Could not verify owner access: ${ownerError.message}` }, 403);
    if (owner !== true) return jsonResponse({ error: 'Owner access is required for this action.' }, 403);

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    if (action === 'suspend' || action === 'ban' || action === 'restore') {
      return jsonResponse(await applyModeration(userClient, adminClient, payload));
    }
    if (action === 'delete-member') {
      return jsonResponse(await deleteMember(userClient, adminClient, payload));
    }
    if (action === 'remove-poster') {
      return jsonResponse(await removePoster(userClient, adminClient, payload));
    }
    return jsonResponse({ error: 'Choose a supported owner action.' }, 400);
  } catch (error) {
    return jsonResponse({
      error: error instanceof Error ? error.message : 'The owner action failed unexpectedly.'
    }, 400);
  }
});
