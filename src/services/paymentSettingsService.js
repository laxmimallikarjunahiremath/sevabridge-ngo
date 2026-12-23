import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

const DEFAULT_SETTINGS = {
  id: 1,
  payee_name: 'SevaBridge NGO',
  upi_id: '',
  bank_account_name: '',
  bank_name: '',
  account_number: '',
  ifsc_code: '',
};

export async function getPaymentSettings() {
  if (!isSupabaseConfigured || !supabase) {
    return DEFAULT_SETTINGS;
  }

  const { data, error } = await supabase
    .from('ngo_payment_settings')
    .select(
      'id, payee_name, upi_id, bank_account_name, bank_name, account_number, ifsc_code, updated_at'
    )
    .eq('id', 1)
    .maybeSingle();

  if (error || !data) {
    return DEFAULT_SETTINGS;
  }

  return data;
}

export async function savePaymentSettings(payload) {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const { data, error } = await supabase
    .from('ngo_payment_settings')
    .upsert(
      {
        id: 1,
        payee_name: (payload.payee_name || 'SevaBridge NGO').trim(),
        upi_id: (payload.upi_id || '').trim(),
        bank_account_name: (payload.bank_account_name || '').trim(),
        bank_name: (payload.bank_name || '').trim(),
        account_number: (payload.account_number || '').trim(),
        ifsc_code: (payload.ifsc_code || '').trim().toUpperCase(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    )
    .select(
      'id, payee_name, upi_id, bank_account_name, bank_name, account_number, ifsc_code, updated_at'
    )
    .single();

  if (error) throw error;
  return data;
}
