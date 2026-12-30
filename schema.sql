create table factories(id uuid primary key default gen_random_uuid(), owner_id uuid references auth.users not null unique, facility text not null,
  trial_started_at timestamptz not null default now(), subscription_status text not null default 'trial');
create table factory_staff(user_id uuid primary key references auth.users, factory_id uuid references factories not null, role text not null check(role in('owner','manager','supervisor')));
create table batches(id uuid primary key default gen_random_uuid(), factory_id uuid references factories not null, created_at timestamptz not null default now(),
  shift text, grade text check(grade in('Clean HDPE','Mixed Film','High-PVC')), plastic_kg numeric check(plastic_kg>0), temp_c numeric, oil_l numeric check(oil_l>=0), char_kg numeric check(char_kg>=0),
  verified boolean not null default false);
create table brand_partners(id uuid primary key default gen_random_uuid(), owner_id uuid references auth.users, name text not null, category text,
  total_plastic_erased_kg numeric not null default 0, badges_minted int not null default 0);
create sequence badge_no start 1001;
create table verified_badges(serial text primary key, brand_id uuid references brand_partners, batch_id uuid references batches,
  product_name text, plastic_kg numeric, facility text, created_at timestamptz default now());
alter table factory_staff enable row level security; create policy s on factory_staff for select using(user_id=auth.uid());
alter table factories enable row level security; alter table batches enable row level security;
alter table brand_partners enable row level security; alter table verified_badges enable row level security;
create policy a on factories for select using(id in(select factory_id from factory_staff where user_id=auth.uid()));
create policy b on batches for select using(factory_id in(select factory_id from factory_staff where user_id=auth.uid()));
create policy c on batches for insert with check(not verified and created_at>now()-interval '5 minutes' and factory_id in
  (select id from factories where id in(select factory_id from factory_staff where user_id=auth.uid()) and (subscription_status='active' or trial_started_at>now()-interval '30 days')));
create policy d on brand_partners for select using(true);
create policy e on verified_badges for select using(true);
create view verified_batches as select b.id,b.created_at,b.plastic_kg,f.facility from batches b join factories f on f.id=b.factory_id where b.verified;
create function public_totals() returns json language sql security definer set search_path=public as
  $$ select json_build_object('kg',coalesce(sum(plastic_kg),0),'oil',coalesce(sum(oil_l),0)) from batches where verified $$;
create function mint_badge(p_brand uuid,p_batch uuid,p_name text) returns text language plpgsql security definer set search_path=public as $$
declare b batches; s text;
begin
  if not exists(select 1 from brand_partners where id=p_brand and owner_id=auth.uid()) then raise exception 'Not your brand'; end if;
  select * into b from batches where id=p_batch and verified for update;
  if not found then raise exception 'Batch not verified'; end if;
  if (select coalesce(sum(plastic_kg),0) from verified_badges where batch_id=p_batch)+1.4>b.plastic_kg then raise exception 'Batch fully claimed'; end if;
  s:='ARCS-'||lpad(nextval('badge_no')::text,5,'0');
  insert into verified_badges select s,p_brand,p_batch,p_name,1.4,facility,now() from factories where id=b.factory_id;
  update brand_partners set total_plastic_erased_kg=total_plastic_erased_kg+1.4, badges_minted=badges_minted+1 where id=p_brand;
  return s;
end $$;
