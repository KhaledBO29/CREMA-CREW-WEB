begin;

create extension if not exists pg_cron with schema pg_catalog;

create type public.product_type as enum ('DROP', 'STOCK', 'CUSTOM');
create type public.product_status as enum ('AVAILABLE', 'SOLD_OUT', 'ARCHIVED');
create type public.garment_category as enum ('UPPER_BODY', 'LOWER_BODY', 'OUTERWEAR', 'ACCESSORY');
create type public.garment_size as enum ('S', 'M', 'L', 'XL', 'UNIQUE');
create type public.order_status as enum ('PENDING', 'RESERVED', 'PAID', 'SHIPPED', 'CANCELLED');
create type public.custom_request_type as enum ('PERSONALIZADO', 'DOTACION');
create type public.custom_request_status as enum ('PENDING', 'IN_REVIEW', 'QUOTED', 'CLOSED');

create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (btrim(name) <> ''),
  description text not null,
  technical_specs jsonb not null default '{}' check (jsonb_typeof(technical_specs) = 'object'),
  price numeric(12, 2) not null check (price >= 0),
  type public.product_type not null,
  status public.product_status not null default 'AVAILABLE',
  images text[] not null default '{}',
  tryon_garment_url text check (btrim(tryon_garment_url) <> ''),
  garment_category public.garment_category not null,
  created_at timestamptz not null default now()
);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  size public.garment_size not null,
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  reserved_quantity integer not null default 0 check (reserved_quantity between 0 and stock_quantity),
  unique (product_id, size)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null check (btrim(customer_name) <> ''),
  customer_email text not null check (btrim(customer_email) <> ''),
  customer_phone text not null check (btrim(customer_phone) <> ''),
  shipping_address text not null check (btrim(shipping_address) <> ''),
  total_amount numeric(14, 2) not null check (total_amount >= 0),
  status public.order_status not null default 'PENDING',
  reservation_expires_at timestamptz,
  created_at timestamptz not null default now(),
  check (status <> 'RESERVED' or reservation_expires_at is not null)
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_variant_id uuid not null references public.product_variants(id),
  quantity integer not null check (quantity > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  unique (order_id, product_variant_id)
);

create table public.custom_requests (
  id uuid primary key default gen_random_uuid(),
  client_name text not null check (btrim(client_name) <> ''),
  contact_info text not null check (btrim(contact_info) <> ''),
  request_type public.custom_request_type not null,
  estimated_quantity integer not null check (estimated_quantity > 0),
  description text not null check (btrim(description) <> ''),
  reference_image_url text,
  status public.custom_request_status not null default 'PENDING',
  created_at timestamptz not null default now()
);

create table public.tryon_sessions (
  id uuid primary key default gen_random_uuid(),
  session_token uuid unique,
  user_id uuid unique references auth.users(id) on delete cascade,
  attempts_count integer not null default 0,
  last_reset_at timestamptz not null default now(),
  check (num_nonnulls(session_token, user_id) = 1),
  check (attempts_count between 0 and (case when user_id is null then 5 else 15 end))
);

create index orders_expiring_reservations
  on public.orders (reservation_expires_at, id) where status = 'RESERVED';
create index order_items_variant_idx on public.order_items (product_variant_id);

alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.custom_requests enable row level security;
alter table public.tryon_sessions enable row level security;

create policy "Public catalog" on public.products for select to anon, authenticated using (true);
create policy "Public variant inventory" on public.product_variants for select to anon, authenticated using (true);

revoke all on public.products, public.product_variants, public.orders, public.order_items,
  public.custom_requests, public.tryon_sessions from public, anon, authenticated, service_role;

grant select on public.products, public.product_variants to anon, authenticated, service_role;
grant insert, update on public.products to service_role;
grant insert (product_id, size, stock_quantity), update (stock_quantity)
  on public.product_variants to service_role;
grant select on public.orders, public.order_items, public.custom_requests to service_role;
grant insert (client_name, contact_info, request_type, estimated_quantity, description, reference_image_url),
  update (status) on public.custom_requests to service_role;

-- RN01 y RN05: el selector consulta esta vista; las cotizaciones no son prendas comprables.
create view public.tryon_available_products with (security_invoker = true) as
select p.id, p.slug, p.name, p.images, p.tryon_garment_url, p.garment_category,
       sum(v.stock_quantity - v.reserved_quantity) as available_quantity
from public.products p
join public.product_variants v on v.product_id = p.id
where p.status = 'AVAILABLE' and p.type <> 'CUSTOM' and p.tryon_garment_url is not null
group by p.id
having sum(v.stock_quantity - v.reserved_quantity) > 0;

revoke all on public.tryon_available_products from public, anon, authenticated, service_role;
grant select on public.tryon_available_products to anon, authenticated, service_role;

-- RN04, RN05 y RN06: agrupa líneas repetidas, bloquea en orden estable y fija precios del catálogo.
create function public.reserve_order(
  p_order_id uuid,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_shipping_address text,
  p_items jsonb
)
returns table (order_id uuid, status public.order_status, total_amount numeric, reservation_expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  v_variant_ids uuid[];
  v_quantities integer[];
  v_order public.orders%rowtype;
  v_total numeric;
begin
  if p_order_id is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'INVALID_CHECKOUT';
  end if;
  if jsonb_array_length(p_items) not between 1 and 100 then
    raise exception using errcode = '22023', message = 'INVALID_CART_SIZE';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as item(variant_id uuid, quantity integer)
    where item.variant_id is null or item.quantity is null or item.quantity <= 0
  ) then
    raise exception using errcode = '22023', message = 'INVALID_CART_ITEM';
  end if;

  select array_agg(line.variant_id order by line.variant_id),
         array_agg(line.quantity order by line.variant_id)
    into v_variant_ids, v_quantities
  from (
    select item.variant_id, sum(item.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as item(variant_id uuid, quantity integer)
    group by item.variant_id
  ) line;

  perform pg_advisory_xact_lock(hashtextextended('crema-order:' || p_order_id::text, 0));
  select o.* into v_order from public.orders o where o.id = p_order_id for update;
  if found then
    if row(v_order.customer_name, v_order.customer_email, v_order.customer_phone, v_order.shipping_address)
       is distinct from row(p_customer_name, p_customer_email, p_customer_phone, p_shipping_address)
       or exists (
         select v.id, v.quantity from unnest(v_variant_ids, v_quantities) as v(id, quantity)
         except
         select oi.product_variant_id, oi.quantity from public.order_items oi where oi.order_id = p_order_id
       )
       or cardinality(v_variant_ids) <> (select count(*) from public.order_items oi where oi.order_id = p_order_id)
    then
      raise exception using errcode = '22023', message = 'ORDER_ID_CONFLICT';
    end if;
    if v_order.status = 'RESERVED' and v_order.reservation_expires_at <= clock_timestamp() then
      raise exception using errcode = '22023', message = 'RESERVATION_EXPIRED';
    end if;
    return query select v_order.id, v_order.status, v_order.total_amount, v_order.reservation_expires_at;
    return;
  end if;

  perform p.id from public.products p
  where p.id in (select v.product_id from public.product_variants v where v.id = any(v_variant_ids))
  order by p.id for share;

  perform v.id from public.product_variants v
  where v.id = any(v_variant_ids) order by v.id for update;

  if exists (
    select 1 from unnest(v_variant_ids, v_quantities) as line(id, quantity)
    left join public.product_variants v on v.id = line.id
    left join public.products p on p.id = v.product_id
    where p.id is null or p.type = 'CUSTOM' or p.status <> 'AVAILABLE'
       or v.stock_quantity - v.reserved_quantity < line.quantity
  ) then
    raise exception using errcode = '22023', message = 'INSUFFICIENT_OR_UNAVAILABLE_STOCK';
  end if;

  if exists (
    select 1 from unnest(v_variant_ids, v_quantities) as line(id, quantity)
    join public.product_variants v on v.id = line.id
    join public.products p on p.id = v.product_id
    where p.type = 'DROP'
    group by p.id
    having sum(line.quantity) > 2
  ) then
    raise exception using errcode = '22023', message = 'DROP_LIMIT_EXCEEDED';
  end if;

  select sum(p.price * line.quantity) into v_total
  from unnest(v_variant_ids, v_quantities) as line(id, quantity)
  join public.product_variants v on v.id = line.id
  join public.products p on p.id = v.product_id;

  insert into public.orders (
    id, customer_name, customer_email, customer_phone, shipping_address,
    total_amount, status, reservation_expires_at
  ) values (
    p_order_id, p_customer_name, p_customer_email, p_customer_phone, p_shipping_address,
    v_total, 'RESERVED', clock_timestamp() + interval '10 minutes'
  ) returning * into v_order;

  insert into public.order_items (order_id, product_variant_id, quantity, unit_price)
  select v_order.id, v.id, line.quantity, p.price
  from unnest(v_variant_ids, v_quantities) as line(id, quantity)
  join public.product_variants v on v.id = line.id
  join public.products p on p.id = v.product_id;

  update public.product_variants v
  set reserved_quantity = v.reserved_quantity + line.quantity
  from unnest(v_variant_ids, v_quantities) as line(id, quantity)
  where v.id = line.id;

  return query select v_order.id, v_order.status, v_order.total_amount, v_order.reservation_expires_at;
end;
$$;

-- El servidor llama esta función después de validar el pago con el proveedor.
create function public.confirm_order_payment(p_order_id uuid)
returns public.order_status
language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_status public.order_status;
begin
  select o.* into v_order from public.orders o where o.id = p_order_id for update;
  if not found then
    raise exception using errcode = '22023', message = 'ORDER_NOT_FOUND';
  end if;
  if v_order.status <> 'RESERVED' then
    return v_order.status;
  end if;

  perform v.id from public.product_variants v
  join public.order_items oi on oi.product_variant_id = v.id
  where oi.order_id = p_order_id
  order by v.id for update of v;

  v_status := case when v_order.reservation_expires_at > clock_timestamp() then 'PAID' else 'CANCELLED' end;
  update public.product_variants v
  set reserved_quantity = v.reserved_quantity - oi.quantity,
      stock_quantity = v.stock_quantity - case when v_status = 'PAID' then oi.quantity else 0 end
  from public.order_items oi
  where oi.order_id = p_order_id and oi.product_variant_id = v.id;

  update public.orders o set status = v_status where o.id = p_order_id;
  return v_status;
end;
$$;

create function public.release_expired_reservations()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_order_ids uuid[];
begin
  select array_agg(expired.id) into v_order_ids
  from (
    select o.id from public.orders o
    where o.status = 'RESERVED' and o.reservation_expires_at <= statement_timestamp()
    order by o.reservation_expires_at, o.id
    limit 500 for update skip locked
  ) expired;

  if v_order_ids is null then
    return 0;
  end if;

  perform v.id from public.product_variants v
  where v.id in (
    select oi.product_variant_id from public.order_items oi where oi.order_id = any(v_order_ids)
  )
  order by v.id for update;

  update public.product_variants v
  set reserved_quantity = v.reserved_quantity - released.quantity::integer
  from (
    select oi.product_variant_id, sum(oi.quantity) as quantity
    from public.order_items oi
    where oi.order_id = any(v_order_ids)
    group by oi.product_variant_id
  ) released
  where v.id = released.product_variant_id;

  update public.orders o set status = 'CANCELLED' where o.id = any(v_order_ids);
  return cardinality(v_order_ids);
end;
$$;

-- RN01 y RN03: se vuelven a validar producto y talla antes de consumir un intento.
-- El servidor pasa el ID de Auth verificado o su token de sesión anónimo firmado.
create function public.consume_tryon_attempt(
  p_variant_id uuid,
  p_session_token uuid default null,
  p_user_id uuid default null
)
returns table (attempts_count integer, remaining_attempts integer)
language plpgsql security definer set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_day_start timestamptz := date_trunc('day', v_now, 'America/Bogota');
  v_attempts integer;
  v_limit integer;
begin
  if num_nonnulls(p_session_token, p_user_id) <> 1 then
    raise exception using errcode = '22023', message = 'INVALID_TRYON_IDENTITY';
  end if;

  perform p.id from public.products p
  where p.id = (select v.product_id from public.product_variants v where v.id = p_variant_id)
    and p.status = 'AVAILABLE' and p.type <> 'CUSTOM' and p.tryon_garment_url is not null
  for share;
  if not found then
    raise exception using errcode = '22023', message = 'TRYON_VARIANT_UNAVAILABLE';
  end if;

  perform v.id from public.product_variants v
  where v.id = p_variant_id and v.stock_quantity > v.reserved_quantity for share;
  if not found then
    raise exception using errcode = '22023', message = 'TRYON_VARIANT_UNAVAILABLE';
  end if;

  if p_user_id is null then
    v_limit := 5;
    insert into public.tryon_sessions as s (session_token, attempts_count, last_reset_at)
    values (p_session_token, 1, v_now)
    on conflict (session_token) do update set attempts_count = s.attempts_count + 1
    where s.attempts_count < v_limit
    returning s.attempts_count into v_attempts;
  else
    v_limit := 15;
    insert into public.tryon_sessions as s (user_id, attempts_count, last_reset_at)
    values (p_user_id, 1, v_day_start)
    on conflict (user_id) do update
    set attempts_count = case when s.last_reset_at < v_day_start then 1 else s.attempts_count + 1 end,
        last_reset_at = greatest(s.last_reset_at, v_day_start)
    where s.last_reset_at < v_day_start or s.attempts_count < v_limit
    returning s.attempts_count into v_attempts;
  end if;

  if v_attempts is null then
    raise exception using errcode = '22023', message = 'TRYON_QUOTA_EXCEEDED';
  end if;
  return query select v_attempts, v_limit - v_attempts;
end;
$$;

revoke all on function public.reserve_order(uuid, text, text, text, text, jsonb),
  public.confirm_order_payment(uuid), public.release_expired_reservations(),
  public.consume_tryon_attempt(uuid, uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.reserve_order(uuid, text, text, text, text, jsonb),
  public.confirm_order_payment(uuid), public.release_expired_reservations(),
  public.consume_tryon_attempt(uuid, uuid, uuid) to service_role;

-- Suscribirse a cambios de estas tablas y volver a consultar la vista del selector.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and not puballtables) then
    alter publication supabase_realtime add table public.products, public.product_variants;
  end if;
end;
$$;

select cron.schedule(
  'crema-release-expired-reservations',
  '1 second',
  'select public.release_expired_reservations()'
);

commit;
