-- Scan tab (7 Dec): short names and the chip order. Safe to run twice.
update public.screeners set name = 'VCP breakout' where name = 'VCP breakout today';
update public.screeners set name = 'VCP HG' where name = 'VCP Hiren Gabani';
update public.screeners set name = 'LuxCom' where name = 'Momentum 70% off lows';
update public.screeners set position = case name
  when 'LuxSuper' then 1 when 'VCP forming' then 2 when 'VCP breakout' then 3
  when 'VCP trend template' then 4 when 'VCP HG' then 5 when 'LuxCom' then 6 else position end;
select id, name, position, enabled from public.screeners order by position, id;
