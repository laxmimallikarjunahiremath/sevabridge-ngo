-- ============================================================================
-- Migration 009: College Demo / Test Mode Payment Simulator RPCs
-- Allows testing Success / Pending / Failed UPI donations in Supabase
-- without requiring a Razorpay merchant account or PAN.
-- ============================================================================

alter table public.donations
  drop constraint if exists donations_donation_type_check;

alter table public.donations
  add constraint donations_donation_type_check
  check (
    donation_type in (
      'Cash',
      'UPI',
      'Razorpay UPI',
      'UPI QR',
      'Test Mode UPI',
      'Bank Transfer',
      'Item Donation',
      'monetary',
      'in_kind',
      'recurring'
    )
  );

create or replace function public.record_demo_test_donation(
  p_amount numeric,
  p_donor_name text,
  p_donor_email text,
  p_donor_phone text default '',
  p_purpose text default 'Community Relief Fund',
  p_outcome text default 'success',
  p_payment_method text default 'upi_test_simulator'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_donor_email, '')));
  v_name text := trim(coalesce(p_donor_name, ''));
  v_phone text := trim(coalesce(p_donor_phone, ''));
  v_safe_phone text;
  v_purpose text := coalesce(nullif(trim(p_purpose), ''), 'Community Relief Fund');
  v_outcome text := lower(trim(coalesce(p_outcome, 'success')));
  v_donor_id uuid;
  v_donation_id uuid;
  v_suffix text;
  v_order_id text;
  v_tx_id text;
begin
  if p_amount is null or p_amount < 1 then
    raise exception 'Donation amount must be at least 1 INR.';
  end if;

  if char_length(v_name) < 2 then
    raise exception 'Donor name must be at least 2 characters.';
  end if;

  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid donor email address.';
  end if;

  if v_outcome not in ('success', 'pending', 'failed') then
    raise exception 'Invalid simulated outcome.';
  end if;

  -- Reuse existing donor by email or create a new donor record
  select id into v_donor_id
  from public.donors
  where lower(email) = v_email
  limit 1;

  if v_donor_id is null then
    v_safe_phone := case
      when char_length(regexp_replace(v_phone, '\D', '', 'g')) >= 7 then v_phone
      else '0000000000'
    end;

    insert into public.donors (user_id, full_name, email, phone, address)
    values (auth.uid(), v_name, v_email, v_safe_phone, '')
    on conflict (email) do update set full_name = excluded.full_name
    returning id into v_donor_id;
  end if;

  v_suffix := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  v_order_id := 'SIM_ORDER_' || v_suffix;
  v_tx_id := case
    when v_outcome = 'pending' then ''
    else 'SIM_TXN_' || v_suffix
  end;

  insert into public.donations (
    donor_id,
    donor_name,
    donor_email,
    donor_phone,
    amount,
    donation_type,
    purpose,
    payment_reference,
    transaction_id,
    payment_status,
    payment_method,
    failure_reason,
    paid_at,
    donation_date,
    created_by
  )
  values (
    v_donor_id,
    v_name,
    v_email,
    v_phone,
    round(p_amount, 2),
    'Test Mode UPI',
    v_purpose,
    coalesce(nullif(v_tx_id, ''), v_order_id),
    coalesce(nullif(v_tx_id, ''), v_order_id),
    v_outcome,
    coalesce(nullif(trim(p_payment_method), ''), 'upi_test_simulator'),
    case when v_outcome = 'failed' then 'Simulated payment decline (Test Mode Demo).' else '' end,
    case when v_outcome = 'success' then now() else null end,
    current_date,
    auth.uid()
  )
  returning id into v_donation_id;

  return jsonb_build_object(
    'donation_id', v_donation_id,
    'status', v_outcome,
    'order_id', v_order_id,
    'transaction_id', coalesce(nullif(v_tx_id, ''), v_order_id)
  );
end;
$$;

revoke all on function public.record_demo_test_donation(numeric, text, text, text, text, text, text) from public;
grant execute on function public.record_demo_test_donation(numeric, text, text, text, text, text, text) to anon, authenticated;

create or replace function public.complete_demo_test_donation(
  p_donation_id uuid,
  p_new_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text := lower(trim(coalesce(p_new_status, '')));
  v_row public.donations%rowtype;
  v_suffix text;
begin
  if v_status not in ('success', 'failed') then
    raise exception 'Simulated status must be success or failed.';
  end if;

  select * into v_row
  from public.donations
  where id = p_donation_id
    and donation_type = 'Test Mode UPI';

  if v_row.id is null then
    raise exception 'Simulated Test Mode donation record not found.';
  end if;

  if v_row.payment_status = 'success' then
    return jsonb_build_object('donation_id', v_row.id, 'status', 'success', 'alreadyProcessed', true);
  end if;

  v_suffix := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));

  update public.donations
  set
    payment_status = v_status,
    transaction_id = case
      when v_row.transaction_id like 'SIM_TXN_%' then v_row.transaction_id
      else 'SIM_TXN_' || v_suffix
    end,
    payment_reference = case
      when v_row.payment_reference like 'SIM_TXN_%' then v_row.payment_reference
      else 'SIM_TXN_' || v_suffix
    end,
    failure_reason = case
      when v_status = 'failed' then 'Simulated payment decline (Test Mode Demo).'
      else ''
    end,
    paid_at = case when v_status = 'success' then now() else null end
  where id = v_row.id;

  return jsonb_build_object('donation_id', v_row.id, 'status', v_status, 'alreadyProcessed', false);
end;
$$;

revoke all on function public.complete_demo_test_donation(uuid, text) from public;
grant execute on function public.complete_demo_test_donation(uuid, text) to anon, authenticated;
