import { supabase } from '../lib/supabaseClient';
import { notifyDatabaseUpdated } from './volunteerService';

function assertClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check your .env.local file.');
  }
}

export async function listInventory() {
  assertClient();
  const { data, error } = await supabase
    .from('inventory')
    .select('id, item_name, category, quantity, unit, condition, created_at, updated_at')
    .order('updated_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createInventoryItem(payload) {
  assertClient();
  const { data, error } = await supabase
    .from('inventory')
    .insert({
      item_name: payload.item_name.trim(),
      category: payload.category,
      quantity: Number(payload.quantity) || 0,
      unit: payload.unit.trim(),
      condition: payload.condition,
    })
    .select('id, item_name, category, quantity, unit, condition, created_at, updated_at')
    .single();

  if (error) throw error;
  notifyDatabaseUpdated();
  return data;
}

export async function updateInventoryItem(id, payload) {
  assertClient();
  const { data, error } = await supabase
    .from('inventory')
    .update({
      item_name: payload.item_name.trim(),
      category: payload.category,
      quantity: Number(payload.quantity) || 0,
      unit: payload.unit.trim(),
      condition: payload.condition,
    })
    .eq('id', id)
    .select('id, item_name, category, quantity, unit, condition, created_at, updated_at')
    .single();

  if (error) throw error;
  notifyDatabaseUpdated();
  return data;
}

export async function deleteInventoryItem(id) {
  assertClient();
  const { error } = await supabase.from('inventory').delete().eq('id', id);
  if (error) throw error;
  notifyDatabaseUpdated();
}

export async function listResourceDistributions() {
  assertClient();
  const { data, error } = await supabase
    .from('resource_distributions')
    .select(
      'id, inventory_id, quantity_distributed, distribution_date, recipient_name, created_at, inventory(id, item_name, category, unit)'
    )
    .order('distribution_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createResourceDistribution(payload) {
  assertClient();
  const { data, error } = await supabase
    .from('resource_distributions')
    .insert({
      inventory_id: payload.inventory_id,
      quantity_distributed: Number(payload.quantity_distributed),
      distribution_date: payload.distribution_date,
      recipient_name: payload.recipient_name.trim(),
    })
    .select(
      'id, inventory_id, quantity_distributed, distribution_date, recipient_name, created_at, inventory(id, item_name, category, unit)'
    )
    .single();

  if (error) throw error;
  notifyDatabaseUpdated();
  return data;
}

export async function deleteResourceDistribution(id) {
  assertClient();
  const { error } = await supabase.from('resource_distributions').delete().eq('id', id);
  if (error) throw error;
  notifyDatabaseUpdated();
}
