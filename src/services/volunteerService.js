import { supabase } from '../lib/supabaseClient';

function assertClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check your .env.local file.');
  }
}

export function notifyDatabaseUpdated() {
  window.dispatchEvent(new CustomEvent('ngo:db-updated'));
}

const VOLUNTEER_COLUMNS =
  'id, user_id, full_name, email, phone, address, skills, registration_date, status, created_at';

export async function listVolunteers() {
  assertClient();
  const { data, error } = await supabase
    .from('volunteers')
    .select(VOLUNTEER_COLUMNS)
    .order('registration_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function getOwnVolunteerRecord(userId) {
  assertClient();
  const { data, error } = await supabase
    .from('volunteers')
    .select(VOLUNTEER_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function createVolunteer(payload) {
  assertClient();
  const { data, error } = await supabase
    .from('volunteers')
    .insert({
      user_id: payload.user_id || null,
      full_name: payload.full_name.trim(),
      email: payload.email.trim().toLowerCase(),
      phone: payload.phone.trim(),
      address: (payload.address || '').trim(),
      skills: (payload.skills || '').trim(),
      registration_date:
        payload.registration_date || new Date().toISOString().slice(0, 10),
      ...(payload.status ? { status: payload.status } : {}),
    })
    .select(VOLUNTEER_COLUMNS)
    .single();

  if (error) throw error;
  notifyDatabaseUpdated();
  return data;
}

export async function updateVolunteer(id, payload) {
  assertClient();
  const { data, error } = await supabase
    .from('volunteers')
    .update({
      full_name: payload.full_name.trim(),
      email: payload.email.trim().toLowerCase(),
      phone: payload.phone.trim(),
      address: (payload.address || '').trim(),
      skills: (payload.skills || '').trim(),
      ...(payload.registration_date
        ? { registration_date: payload.registration_date }
        : {}),
      ...(payload.status ? { status: payload.status } : {}),
    })
    .eq('id', id)
    .select(VOLUNTEER_COLUMNS)
    .single();

  if (error) throw error;
  notifyDatabaseUpdated();
  return data;
}

export async function deleteVolunteer(id) {
  assertClient();
  const { error } = await supabase.from('volunteers').delete().eq('id', id);
  if (error) throw error;
  notifyDatabaseUpdated();
}
