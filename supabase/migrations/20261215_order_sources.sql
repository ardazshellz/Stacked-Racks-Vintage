-- Where a website buyer found the shop: their own answer at checkout and the source the site recorded.
alter table public.orders add column if not exists heard_from text not null default '';
alter table public.orders add column if not exists came_from text not null default '';
