-- One Million Dots — схема базы для Supabase.
-- Запустить один раз: Supabase → SQL Editor → New query → вставить всё → Run.
-- Повторный запуск безопасен (всё через "if not exists" / "or replace").

-- ============ Таблицы ============

create table if not exists public.orders (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,                                   -- MD-XXXXX, покупатель пишет его в комментарии PayPal
  country     text not null check (country ~ '^[0-9]{3}$'),           -- ISO numeric (id страны в world-atlas)
  name        text not null check (char_length(name) between 2 and 24),
  dots        int  not null check (dots in (1, 5, 25)),
  amount_usd  numeric(6,2) generated always as
                (case dots when 1 then 1 when 5 then 4 when 25 then 15 end) stored,
  lon         double precision not null check (lon between -180 and 180),
  lat         double precision not null check (lat between -90 and 90),
  status      text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
create index if not exists orders_status_created_idx on public.orders (status, created_at desc);

-- Кто может подтверждать заказы
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- ============ Доступ (RLS) ============
-- Посетители не читают и не пишут таблицы напрямую: только через функции ниже.
-- Админ читает заказы напрямую, меняет статус только через decide_order.

alter table public.orders enable row level security;
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

drop policy if exists "admins read orders" on public.orders;
create policy "admins read orders" on public.orders
  for select to authenticated using (public.is_admin());

drop policy if exists "admin sees own row" on public.admins;
create policy "admin sees own row" on public.admins
  for select to authenticated using (user_id = auth.uid());

-- ============ Функции для сайта ============

-- Создать заявку (статус pending). Возвращает код и сумму.
create or replace function public.create_order(
  p_country text, p_name text, p_dots int, p_lon double precision, p_lat double precision
)
returns table (code text, amount_usd numeric)
language plpgsql security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_code text;
begin
  if v_name ~* '(fuck|shit|bitch|cunt|nazi|hitler|porn|whore)' then
    raise exception 'name_not_allowed';
  end if;
  -- Грубая защита от спама: не больше 300 новых заявок за 10 минут на весь сайт
  if (select count(*) from public.orders o
      where o.status = 'pending' and o.created_at > now() - interval '10 minutes') >= 300 then
    raise exception 'too_many_orders';
  end if;
  loop
    v_code := 'MD-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 5));
    exit when not exists (select 1 from public.orders o where o.code = v_code);
  end loop;

  insert into public.orders (code, country, name, dots, lon, lat)
  values (v_code, p_country, v_name, p_dots, p_lon, p_lat);

  return query select o.code, o.amount_usd from public.orders o where o.code = v_code;
end;
$$;

-- Подтверждённые точки — видны всем. Код заказа наружу не отдаётся.
create or replace function public.get_dots()
returns table (id uuid, country text, name text, dots int, lon double precision, lat double precision, decided_at timestamptz)
language sql stable security definer
set search_path = public
as $$
  select o.id, o.country, o.name, o.dots, o.lon, o.lat, o.decided_at
  from public.orders o
  where o.status = 'confirmed'
  order by o.decided_at, o.created_at;
$$;

-- Статус своей заявки по коду (покупатель знает только свой код)
create or replace function public.order_status(p_code text)
returns text
language sql stable security definer
set search_path = public
as $$
  select o.status from public.orders o where o.code = upper(btrim(p_code));
$$;

-- Подтвердить / отклонить / вернуть в ожидание. Только админ.
create or replace function public.decide_order(p_id uuid, p_status text)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'not_admin';
  end if;
  if p_status not in ('pending', 'confirmed', 'rejected') then
    raise exception 'bad_status';
  end if;
  update public.orders
     set status = p_status,
         decided_at = case when p_status = 'pending' then null else now() end
   where id = p_id;
end;
$$;

-- ============ Права на таблицы ============
-- Проект создан без автоматической выдачи прав на новые таблицы, поэтому выдаём явно и минимально:
-- посетители (anon) таблиц не видят вовсе, вошедший админ только читает (а что именно — решает RLS выше).
revoke all on public.orders from anon, authenticated;
revoke all on public.admins from anon, authenticated;
grant select on public.orders to authenticated;
grant select on public.admins to authenticated;

-- ============ Права на вызов функций ============
-- Supabase по умолчанию выдаёт права anon/authenticated напрямую, поэтому снимаем и с них, а потом выдаём нужное
revoke all on function public.create_order(text, text, int, double precision, double precision) from public, anon, authenticated;
revoke all on function public.get_dots() from public, anon, authenticated;
revoke all on function public.order_status(text) from public, anon, authenticated;
revoke all on function public.decide_order(uuid, text) from public, anon, authenticated;
revoke all on function public.is_admin() from public, anon, authenticated;

grant execute on function public.create_order(text, text, int, double precision, double precision) to anon, authenticated;
grant execute on function public.get_dots() to anon, authenticated;
grant execute on function public.order_status(text) to anon, authenticated;
grant execute on function public.decide_order(uuid, text) to authenticated;
grant execute on function public.is_admin() to authenticated;

-- ============ Сделать себя админом (выполнить ОТДЕЛЬНО, после создания пользователя) ============
-- 1) Authentication → Users → Add user → ваш email и пароль (Auto Confirm).
-- 2) Затем здесь, подставив свой email:
--    insert into public.admins (user_id) select id from auth.users where email = 'ВАШ_EMAIL';
