import { supabase } from '../lib/supabaseClient';

function assertClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Check your .env.local file.');
  }
}

export async function fetchDashboardAndReportData() {
  assertClient();

  const [
    profilesRes,
    volunteersRes,
    donorsRes,
    donationsRes,
    inventoryRes,
    distributionsRes,
    summaryRpcRes,
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, email, phone, role, created_at')
      .order('created_at', { ascending: false }),
    supabase
      .from('volunteers')
      .select('id, user_id, full_name, email, phone, address, skills, created_at')
      .order('created_at', { ascending: false }),
    supabase
      .from('donors')
      .select('id, user_id, full_name, email, phone, address, created_at')
      .order('created_at', { ascending: false }),
    supabase
      .from('donations')
      .select(
        'id, donor_id, donor_name, donor_email, amount, donation_type, purpose, payment_reference, razorpay_order_id, razorpay_payment_id, transaction_id, payment_status, paid_at, donation_date, created_at, donors(id, full_name, email)'
      )
      .order('donation_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('inventory')
      .select('id, item_name, category, quantity, unit, condition, created_at, updated_at')
      .order('quantity', { ascending: true }),
    supabase
      .from('resource_distributions')
      .select(
        'id, inventory_id, quantity_distributed, distribution_date, recipient_name, created_at, inventory(id, item_name, category, unit)'
      )
      .order('distribution_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase.rpc('get_admin_dashboard_summary'),
  ]);

  const firstError =
    profilesRes.error ||
    volunteersRes.error ||
    donorsRes.error ||
    donationsRes.error ||
    inventoryRes.error ||
    distributionsRes.error;

  if (firstError) throw firstError;

  const profiles = profilesRes.data || [];
  const volunteers = volunteersRes.data || [];
  const donors = donorsRes.data || [];
  const donations = donationsRes.data || [];
  const inventory = inventoryRes.data || [];
  const distributions = distributionsRes.data || [];

  // Use PostgreSQL RPC summary when migration 003 is applied; otherwise compute
  // identically from the exact live query results returned above.
  const rpcSummary = !summaryRpcRes.error ? summaryRpcRes.data : null;

  const verifiedDonations = donations.filter(
    (d) => (d.payment_status || 'success') === 'success'
  );

  const summary = rpcSummary || {
    total_volunteers: volunteers.length,
    total_donors: donors.length,
    total_monetary_donations: verifiedDonations
      .filter((d) => d.donation_type !== 'Item Donation' && d.donation_type !== 'in_kind')
      .reduce((sum, d) => sum + (Number(d.amount) || 0), 0),
    total_item_donations: verifiedDonations.filter(
      (d) => d.donation_type === 'Item Donation' || d.donation_type === 'in_kind'
    ).length,
    successful_donations_count: verifiedDonations.length,
    pending_donations_count: donations.filter((d) => d.payment_status === 'pending').length,
    failed_donations_count: donations.filter((d) => d.payment_status === 'failed').length,
    total_available_items: inventory.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0),
    total_donation_transactions: verifiedDonations.length,
    total_registered_users: profiles.length,
  };

  return {
    profiles,
    volunteers,
    donors,
    donations,
    inventory,
    distributions,
    summary,
  };
}
