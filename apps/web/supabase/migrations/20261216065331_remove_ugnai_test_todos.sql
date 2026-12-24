-- Stop if the temporary table has been repurposed. Never cascade.
do $cleanup$
begin
  lock table public.todos in access exclusive mode;
  if (select count(*) from public.todos) <> 1
     or not exists (select 1 from public.todos where title = 'UGN.AI connection check')
     or (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'todos') <> 1 then
    raise exception 'Unexpected todos data or schema. Review before removing.';
  end if;
  drop table public.todos restrict;
end;
$cleanup$;
