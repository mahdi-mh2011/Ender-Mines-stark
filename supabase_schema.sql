-- ============================================================================
-- مناجم الإندر 3D (Ender Mines 3D) - Supabase Schema, RLS & Atomic RPCs
-- انسخ هذا الملف وشغّله داخل Supabase SQL Editor
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. جدول الملفات الشخصية والتقدم (profiles)
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  username text not null default 'معدّن الإندر',
  coins bigint not null default 0 check (coins >= 0),
  points bigint not null default 0 check (points >= 0),
  blocks_broken bigint not null default 0 check (blocks_broken >= 0),
  pickaxe_level int not null default 1 check (pickaxe_level between 1 and 8),
  unlocked_zones text[] not null default array['surface']::text[],
  current_zone text not null default 'surface',
  skills jsonb not null default '{"speed":0,"crit":0,"luck":0}'::jsonb,
  altar_slots jsonb not null default '{"raw_netherite":false,"ender_crystal":false,"star_shard":false}'::jsonb,
  equipped_skin text,
  equipped_skin_stars int not null default 0,
  updated_at timestamptz not null default now()
);

-- 2. جدول مخزون المعادن (inventory)
create table if not exists public.inventory (
  user_id uuid references public.profiles(id) on delete cascade not null,
  ore_id text not null,
  quantity bigint not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, ore_id)
);

-- 3. جدول عروض متجر اللاعبين (market_listings)
create table if not exists public.market_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid references public.profiles(id) on delete cascade not null,
  seller_name text not null,
  ore_id text not null,
  quantity bigint not null check (quantity > 0),
  price bigint not null check (price > 0),
  created_at timestamptz not null default now()
);

-- 4. جدول السكنات ومستويات النجوم (skins)
create table if not exists public.skins (
  user_id uuid references public.profiles(id) on delete cascade not null,
  skin_id text not null check (skin_id in ('steve', 'villager', 'enderman', 'dragon')),
  stars int not null default 1 check (stars >= 1),
  equipped boolean not null default false,
  obtained_at timestamptz not null default now(),
  primary key (user_id, skin_id)
);

-- فهارس لتحسين سرعة لوحة الترتيب والمتجر
create index if not exists idx_profiles_points_desc on public.profiles (points desc);
create index if not exists idx_market_listings_created_at on public.market_listings (created_at desc);

-- ============================================================================
-- تفعيل سياسات الأمان Row Level Security (RLS)
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.inventory enable row level security;
alter table public.market_listings enable row level security;
alter table public.skins enable row level security;

-- سياسات profiles: القراءة متاحة للوحة الترتيب، والتعديل لصاحب الحساب فقط
drop policy if exists "Public can view leaderboard profiles" on public.profiles;
create policy "Public can view leaderboard profiles"
  on public.profiles for select
  using (true);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- سياسات inventory: كل لاعب يدير مخزونه فقط
drop policy if exists "Users can view own inventory" on public.inventory;
create policy "Users can view own inventory"
  on public.inventory for select
  using (auth.uid() = user_id);

drop policy if exists "Users can upsert own inventory" on public.inventory;
create policy "Users can upsert own inventory"
  on public.inventory for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own inventory" on public.inventory;
create policy "Users can update own inventory"
  on public.inventory for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own inventory" on public.inventory;
create policy "Users can delete own inventory"
  on public.inventory for delete
  using (auth.uid() = user_id);

-- سياسات market_listings: الجميع يرى العروض، والإدارة عبر RPC الآمنة
drop policy if exists "Anyone can view market listings" on public.market_listings;
create policy "Anyone can view market listings"
  on public.market_listings for select
  using (true);

drop policy if exists "Sellers can insert own listings" on public.market_listings;
create policy "Sellers can insert own listings"
  on public.market_listings for insert
  with check (auth.uid() = seller_id);

drop policy if exists "Sellers can delete own listings" on public.market_listings;
create policy "Sellers can delete own listings"
  on public.market_listings for delete
  using (auth.uid() = seller_id);

-- سياسات skins: كل لاعب يرى ويدير سكناته فقط
drop policy if exists "Users can view own skins" on public.skins;
create policy "Users can view own skins"
  on public.skins for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own skins" on public.skins;
create policy "Users can insert own skins"
  on public.skins for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own skins" on public.skins;
create policy "Users can update own skins"
  on public.skins for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- إنشاء الملف الشخصي تلقائياً عند تسجيل مستخدم جديد
-- ============================================================================

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, username)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'username'), ''), split_part(new.email, '@', 1), 'معدّن الإندر')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================================
-- دوال المعاملات الذرية الآمنة (Atomic RPC Transactions)
-- ============================================================================

-- 1. عرض معدن للبيع في المتجر
create or replace function public.create_market_listing(
  p_ore_id text,
  p_quantity bigint,
  p_price bigint
)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_current_qty bigint;
  v_username text;
  v_listing_id uuid;
begin
  if v_user_id is null then
    raise exception 'يجب تسجيل الدخول أولاً';
  end if;

  if p_quantity <= 0 or p_price <= 0 then
    raise exception 'الكمية والسعر يجب أن يكونا أكبر من الصفر';
  end if;

  select username into v_username from public.profiles where id = v_user_id;
  if v_username is null then
    raise exception 'لم يتم العثور على ملف اللاعب';
  end if;

  select quantity into v_current_qty
  from public.inventory
  where user_id = v_user_id and ore_id = p_ore_id
  for update;

  if v_current_qty is null or v_current_qty < p_quantity then
    raise exception 'الكمية غير كافية في المخزون';
  end if;

  update public.inventory
  set quantity = quantity - p_quantity, updated_at = now()
  where user_id = v_user_id and ore_id = p_ore_id;

  insert into public.market_listings (seller_id, seller_name, ore_id, quantity, price)
  values (v_user_id, v_username, p_ore_id, p_quantity, p_price)
  returning id into v_listing_id;

  return v_listing_id;
end;
$$;

-- 2. شراء عرض من متجر اللاعبين بشكل فوري وآمن
create or replace function public.buy_market_listing(p_listing_id uuid)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_buyer_id uuid := auth.uid();
  v_listing record;
  v_buyer_coins bigint;
  v_seller_skin text;
  v_seller_payout bigint;
begin
  if v_buyer_id is null then
    raise exception 'يجب تسجيل الدخول أولاً';
  end if;

  select * into v_listing
  from public.market_listings
  where id = p_listing_id
  for update;

  if not found then
    raise exception 'العرض غير متاح أو تم شراؤه بالفعل';
  end if;

  if v_listing.seller_id = v_buyer_id then
    raise exception 'لا يمكنك شراء عرضك الخاص';
  end if;

  select coins into v_buyer_coins
  from public.profiles
  where id = v_buyer_id
  for update;

  if v_buyer_coins < v_listing.price then
    raise exception 'رصيد العملات غير كافٍ لإتمام الشراء';
  end if;

  -- خصم من المشتري
  update public.profiles
  set coins = coins - v_listing.price, updated_at = now()
  where id = v_buyer_id;

  -- حساب مكافأة سكن الفلجر (+25%) للبائع إن كان مفعّلاً
  select equipped_skin into v_seller_skin
  from public.profiles
  where id = v_listing.seller_id
  for update;

  v_seller_payout := v_listing.price;
  if v_seller_skin = 'villager' then
    v_seller_payout := round(v_listing.price * 1.25);
  end if;

  -- إضافة الأرباح للبائع
  update public.profiles
  set coins = coins + v_seller_payout, updated_at = now()
  where id = v_listing.seller_id;

  -- إضافة المعدن لمخزون المشتري
  insert into public.inventory (user_id, ore_id, quantity)
  values (v_buyer_id, v_listing.ore_id, v_listing.quantity)
  on conflict (user_id, ore_id)
  do update set quantity = public.inventory.quantity + excluded.quantity, updated_at = now();

  -- حذف العرض
  delete from public.market_listings where id = p_listing_id;

  return jsonb_build_object(
    'ore_id', v_listing.ore_id,
    'quantity', v_listing.quantity,
    'price', v_listing.price
  );
end;
$$;

-- 3. إلغاء عرض واسترجاع المعادن للمخزون
create or replace function public.cancel_market_listing(p_listing_id uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_listing record;
begin
  if v_user_id is null then
    raise exception 'يجب تسجيل الدخول أولاً';
  end if;

  select * into v_listing
  from public.market_listings
  where id = p_listing_id and seller_id = v_user_id
  for update;

  if not found then
    raise exception 'العرض غير موجود أو لا تملك صلاحية إلغائه';
  end if;

  insert into public.inventory (user_id, ore_id, quantity)
  values (v_user_id, v_listing.ore_id, v_listing.quantity)
  on conflict (user_id, ore_id)
  do update set quantity = public.inventory.quantity + excluded.quantity, updated_at = now();

  delete from public.market_listings where id = p_listing_id;
end;
$$;

-- 4. سحب بكج من مذبح السكنات (تحقق من اكتمال الخانات + رفع النجوم عند التكرار)
create or replace function public.open_skin_pack()
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_slots jsonb;
  v_roll float;
  v_skin_id text;
  v_new_stars int;
  v_is_duplicate boolean := false;
begin
  if v_user_id is null then
    raise exception 'يجب تسجيل الدخول أولاً';
  end if;

  select altar_slots into v_slots
  from public.profiles
  where id = v_user_id
  for update;

  if not (
    coalesce((v_slots ->> 'raw_netherite')::boolean, false) and
    coalesce((v_slots ->> 'ender_crystal')::boolean, false) and
    coalesce((v_slots ->> 'star_shard')::boolean, false)
  ) then
    raise exception 'يجب وضع جميع المعادن النادرة الثلاثة في المذبح أولاً';
  end if;

  -- تصفير خانات المذبح
  update public.profiles
  set altar_slots = '{"raw_netherite":false,"ender_crystal":false,"star_shard":false}'::jsonb,
      updated_at = now()
  where id = v_user_id;

  -- سحب عشوائي موزون: ستيف 42%، فلجر 30%، اندر مان 20%، التنين 8%
  v_roll := random() * 100.0;
  if v_roll < 42.0 then
    v_skin_id := 'steve';
  elsif v_roll < 72.0 then
    v_skin_id := 'villager';
  elsif v_roll < 92.0 then
    v_skin_id := 'enderman';
  else
    v_skin_id := 'dragon';
  end if;

  select exists(
    select 1 from public.skins where user_id = v_user_id and skin_id = v_skin_id
  ) into v_is_duplicate;

  insert into public.skins (user_id, skin_id, stars, equipped)
  values (v_user_id, v_skin_id, 1, false)
  on conflict (user_id, skin_id)
  do update set stars = public.skins.stars + 1
  returning stars into v_new_stars;

  -- تحديث نجوم السكن المفعّل إن كان هو نفسه
  update public.profiles
  set equipped_skin_stars = v_new_stars
  where id = v_user_id and equipped_skin = v_skin_id;

  return jsonb_build_object(
    'skin_id', v_skin_id,
    'stars', v_new_stars,
    'is_duplicate', v_is_duplicate
  );
end;
$$;

-- ============================================================================
-- تفعيل Realtime للوحة الترتيب المباشرة ومتجر اللاعبين
-- ============================================================================
alter publication supabase_realtime add table public.profiles;
alter publication supabase_realtime add table public.market_listings;
