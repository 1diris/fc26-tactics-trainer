create or replace function public.fix_mojibake(t text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  src text := U&'\20AC\201A\0192\201E\2026\2020\2021\02C6\2030\0160\2039\0152\017D\2018\2019\201C\201D\2022\2013\2014\02DC\2122\0161\203A\0153\017E\0178';
  dst text := chr(128)||chr(130)||chr(131)||chr(132)||chr(133)||chr(134)||chr(135)||chr(136)||chr(137)||chr(138)||chr(139)||chr(140)||chr(142)||chr(145)||chr(146)||chr(147)||chr(148)||chr(149)||chr(150)||chr(151)||chr(152)||chr(153)||chr(154)||chr(155)||chr(156)||chr(158)||chr(159);
  prepared text;
  decoded text;
begin
  if t is null or t !~ '(Ã|Å|Â|Ä|Ð|Ñ|Ø|Ù)' then return t; end if;
  prepared := regexp_replace(t, '([ÃÄÅ]) ', '\1' || chr(160), 'g');
  begin
    decoded := convert_from(convert_to(translate(prepared, src, dst), 'LATIN1'), 'UTF8');
    return decoded;
  exception when others then return t;
  end;
end;
$$;