
create or replace function public.restore_journal(
    expected_journal jsonb,
    replacement_journal jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
    current_user_id uuid := auth.uid();
    current_journal jsonb;
begin
    if current_user_id is null
       or not public.is_approved() then
        raise exception 'Authorization required';
    end if;

    if replacement_journal is null
       or pg_catalog.jsonb_typeof(
           replacement_journal
       ) is distinct from 'object'
       or pg_catalog.jsonb_typeof(
           replacement_journal -> 'items'
       ) is distinct from 'array'
       or pg_catalog.jsonb_typeof(
           replacement_journal -> 'goals'
       ) is distinct from 'object' then
        raise exception 'Invalid journal';
    end if;

    if pg_catalog.jsonb_array_length(
        replacement_journal -> 'items'
    ) > 50000 then
        raise exception 'Journal entry limit exceeded';
    end if;

    insert into public.nutrition_journals (
        user_id,
        journal
    )
    values (
        current_user_id,
        '{"items":[],"goals":{"cal":0,"pro":0}}'::jsonb
    )
    on conflict (user_id) do nothing;

    select journal
    into current_journal
    from public.nutrition_journals
    where user_id = current_user_id
    for update;

    if not found then
        raise exception 'Journal unavailable';
    end if;

    if current_journal is distinct from expected_journal then
        raise exception
            'Cloud records changed. Prepare a new import preview.';
    end if;

    update public.nutrition_journals
    set journal = replacement_journal
    where user_id = current_user_id;

    if not found then
        raise exception 'Journal update failed';
    end if;
end;
$$;

revoke all on function public.restore_journal(
    jsonb,
    jsonb
) from public, anon;

grant execute on function public.restore_journal(
    jsonb,
    jsonb
) to authenticated;
