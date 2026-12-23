import { supabase } from '../lib/supabaseClient';
import { notifyDatabaseUpdated } from './volunteerService';

function assertClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check your .env.local file.');
  }
}

export async function listDonors() {
  assertClient();
  const { data, error } = await supabase
    .from('donors')
    .select('id, user_id, full_name, email, phone, address, created_at')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function getDonorDonationHistory(donorId) {
  assertClient();
  const { data, error } = await supabase
    .from('donations')
    .select(
      'id, donor_id, amount, donation_type, purpose, payment_reference, donation_date, created_at'
    )
    .eq('donor_id', donorId)
    .order('donation_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function getOwnDonorRecord(userId) {
  assertClient();
  const { data, error } = await supabase
    .from('donors')
    .select('id, user_id, full_name, email, phone, address, created_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function createDonor(payload) {
  assertClient();
  const { data, error } = await supabase
    .from('donors')
    .insert({
      user_id: payload.user_id || null,
      full_name: payload.full_name.trim(),
      email: payload.email.trim().toLowerCase(),
      phone: payload.phone.trim(),
      address: (payload.address || '').trim(),
    })
    .select('id, user_id, full_name, email, phone, address, created_at')
    .single();

  if (error) throw error;
  notifyDatabaseUpdated();
  return data;
}

export async function updateDonor(id, payload) {
  assertClient();
  const { data, error } = await supabase
    .from('donors')
    .update({
      full_name: payload.full_name.trim(),
      email: payload.email.trim().toLowerCase(),
      phone: payload.phone.trim(),
      address: (payload.address || '').trim(),
    })
    .eq('id', id)
    .select('id, user_id, full_name, email, phone, address, created_at')
    .single();

  if (error) throw error;
  notifyDatabaseUpdated();
  return data;
}

export async function deleteDonor(id) {
  assertClient();
  const { error } = await supabase.from('donors').delete().eq('id', id);
  if (error) throw error;
  notifyDatabaseUpdated();
}
