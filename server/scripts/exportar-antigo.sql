-- Junta os dados do sistema antigo (PostgreSQL) em um JSON. Só lê: não altera nada.
-- Como usar: docs/desenvolvimento.md, seção "Importar dados do sistema antigo".
begin transaction isolation level repeatable read read only;
set local timezone = 'UTC';
select json_build_object(
  'customers', (select coalesce(json_agg(t order by "CreatedAt"), '[]') from customers t),
  'products', (select coalesce(json_agg(t order by "CreatedAt"), '[]') from products t),
  'product_parts', (select coalesce(json_agg(t), '[]') from product_parts t),
  'expenses', (select coalesce(json_agg(t order by "CreatedAt"), '[]') from expenses t),
  'orders', (select coalesce(json_agg(t order by "CreatedAt"), '[]') from orders t),
  'order_items', (select coalesce(json_agg(t), '[]') from order_items t),
  'production_schedules', (select coalesce(json_agg(t order by "CreatedAt"), '[]') from production_schedules t),
  'production_schedule_parts', (select coalesce(json_agg(t), '[]') from production_schedule_parts t),
  'service_orders', (select coalesce(json_agg(t order by "CreatedAt"), '[]') from service_orders t),
  'service_order_items', (select coalesce(json_agg(t), '[]') from service_order_items t)
);
commit;
