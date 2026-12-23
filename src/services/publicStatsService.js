import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

const EMPTY_IMPACT_STATS = {
  total_monetary_amount: 0,
  total_donations_count: 0,
  active_volunteers_count: 0,
  total_donors_count: 0,
  total_resource_units: 0,
  total_allocations_count: 0,
  resource_breakdown: [],
  recent_campaigns: [],
};

/**
 * Fetches live aggregate NGO impact statistics from Supabase via the
 * public RPC `get_public_impact_stats`. Never returns fake fallback data.
 */
export async function fetchPublicImpactStats() {
  if (!isSupabaseConfigured || !supabase) {
    return {
      configured: false,
      data: EMPTY_IMPACT_STATS,
      error: null,
    };
  }

  try {
    const { data, error } = await supabase.rpc('get_public_impact_stats');

    if (error) {
      return {
        configured: true,
        data: EMPTY_IMPACT_STATS,
        error: error.message || 'Unable to load live statistics from Supabase.',
      };
    }

    return {
      configured: true,
      data: {
        ...EMPTY_IMPACT_STATS,
        ...(data || {}),
      },
      error: null,
    };
  } catch (err) {
    return {
      configured: true,
      data: EMPTY_IMPACT_STATS,
      error: err?.message || 'Unexpected network error while contacting Supabase.',
    };
  }
}
