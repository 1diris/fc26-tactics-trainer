create or replace function public.fix_mojibake(t text)
returns text language plpgsql immutable set search_path=public as $$
declare
 src text := U&'\20AC\201A\0192\201E\2026\2020\2021\02C6\2030\0160\2039\0152\017D\2018\2019\201C\201D\2022\2013\2014\02DC\2122\0161\203A\0153\017E\0178';
 dst text := chr(128)||chr(130)||chr(131)||chr(132)||chr(133)||chr(134)||chr(135)||chr(136)||chr(137)||chr(138)||chr(139)||chr(140)||chr(142)||chr(145)||chr(146)||chr(147)||chr(148)||chr(149)||chr(150)||chr(151)||chr(152)||chr(153)||chr(154)||chr(155)||chr(156)||chr(158)||chr(159);
 result text := ''; i integer:=1; j integer; n integer; code integer; c text; part text; next_char text; decoded text;
begin
 if t is null then return null; end if;
 while i <= char_length(t) loop
  c:=substr(t,i,1); code:=ascii(c); n:=case when code between 194 and 223 then 2 when code between 224 and 239 then 3 when code between 240 and 244 then 4 else 0 end;
  if n=0 then result:=result||c; i:=i+1; continue; end if;
  part:=c;
  for j in 1..n-1 loop
   next_char:=substr(t,i+j,1);
   if j=1 and code between 195 and 197 and next_char='' then next_char:=chr(160); end if;
   if j=1 and code between 195 and 209 and next_char=' ' then next_char:=chr(160); end if;
   part:=part||next_char;
  end loop;
  begin
   decoded:=convert_from(convert_to(translate(part,src,dst),'LATIN1'),'UTF8');
   if char_length(decoded)=1 then result:=result||decoded; i:=i+n; else result:=result||c; i:=i+1; end if;
  exception when others then result:=result||c; i:=i+1;
  end;
 end loop;
 return result;
end;
$$;