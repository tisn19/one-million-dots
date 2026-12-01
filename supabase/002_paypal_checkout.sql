-- One Million Dots — шаг 2: автоматическая оплата через PayPal Checkout.
-- Запустить один раз в SQL Editor после schema.sql. Повторный запуск безопасен.

alter table public.orders add column if not exists paypal_order_id   text unique;  -- заказ в PayPal (создаёт серверная функция)
alter table public.orders add column if not exists paypal_capture_id text;         -- id списания: по нему ищется платёж и делается возврат
alter table public.orders add column if not exists paid_at           timestamptz;  -- когда PayPal подтвердил оплату

-- Таблицу меняет только серверная функция `paypal` (ключ service_role внутри Supabase).
-- Проект создан без автоматической выдачи прав на таблицы, поэтому серверной роли права выдаём явно.
-- Посетители по-прежнему не имеют к таблице прямого доступа.
grant select, update on public.orders to service_role;
