-- Ejecutar con el propietario. El rol de la aplicación nunca es propietario.
create schema loto;
revoke all on schema loto from public;
grant usage on schema loto to loto_api;
create function loto.org() returns text language sql stable as $$ select nullif(current_setting('loto.org',true),'') $$;
create table loto.users(
 org text not null default loto.org(), name text not null, salt bytea, digest bytea,
 enabled boolean not null default true, version int not null default 1, auth_id uuid, email text,
 primary key(org,name), unique(org,auth_id), check((digest is not null and salt is not null) or auth_id is not null)
);
create table loto.companies(
 org text not null default loto.org(), id text not null, name text not null, initial int not null,
 position bigint generated always as identity, template boolean not null default false,
 fox boolean not null default false, report_name text not null, revision int not null default 0,
 primary key(org,id),check (id ~ '^[a-z0-9-]+$')
);
create unique index company_names on loto.companies(org,lower(name));
create table loto.memberships(
 org text not null default loto.org(), username text not null, company text not null,
 role text not null check(role in ('reader','editor')), primary key(org,username,company),
 foreign key(org,company) references loto.companies, foreign key(org,username) references loto.users
);
create table loto.sessions(
 org text not null default loto.org(), id text not null, username text not null, version int not null,
 expires timestamptz not null, primary key(org,id), foreign key(org,username) references loto.users
);
create index sessions_expiry on loto.sessions(org,expires);
create table loto.attempts(
 org text not null default loto.org(), bucket text not null, counter int not null, until_time timestamptz not null, primary key(org,bucket)
);
create table loto.audit(
 org text not null default loto.org(), id bigint generated always as identity, time timestamptz not null default now(),
 actor text not null, activity text not null, primary key(org,id)
);
create table loto.seeds(
 org text not null default loto.org(), company text not null, year int not null, content json not null,
 primary key(org,company,year), foreign key(org,company) references loto.companies
);
create table loto.imports(
 org text not null default loto.org(), company text not null, checked_at timestamptz not null default now(),
 records json not null, source_hash text not null, primary key(org,company), foreign key(org,company) references loto.companies
);
create table loto.changes(
 org text not null default loto.org(), company text not null, seq int not null, year int not null, token text not null,
 time text not null, event json not null, fingerprint text, primary key(org,company,seq),
 unique(org,company,token), foreign key(org,company,year) references loto.seeds
);
-- Estado de consulta por ejercicio. La fotografía de FoxPro queda separada.
create table loto.years(
 org text not null default loto.org(), company text not null, year int not null,
 mode text not null check(mode in ('local','fox')), content json not null,
 primary key(org,company,year,mode), foreign key(org,company,year) references loto.seeds
);
create table loto.entries(
 org text not null default loto.org(), company text not null, year int not null, mode text not null,
 id int not null, day date not null, kind text not null, number int not null, legacy boolean not null, entry jsonb not null,
 primary key(org,company,year,mode,id), foreign key(org,company,year,mode) references loto.years,
 check(extract(year from day)=year)
);
create unique index entry_number on loto.entries(org,company,year,mode,(extract(month from day)),kind,number,legacy);
create index entries_date on loto.entries(org,company,mode,day,id);
create view loto.movements with (security_invoker=true) as
 select e.org,e.company,e.year,e.mode,e.id,e.day,e.kind,e.number,m.ordinality as line,
 m.value->>'code' as account,m.value->>'center' as center,
 (m.value->>'debit')::bigint as debit,(m.value->>'credit')::bigint as credit
 from loto.entries e cross join lateral jsonb_array_elements(e.entry->'lines') with ordinality as m;

create function loto.allowed(cid text, writing boolean) returns boolean language sql stable security invoker
set search_path = '' as $$
  select exists(select 1 from loto.users u where u.org=loto.org() and u.name=current_setting('loto.actor',true)
    and u.enabled and (u.name='maestro' or exists(select 1 from loto.memberships m where m.org=u.org
    and m.username=u.name and m.company=cid and (not writing or m.role='editor'))))
$$;
do $$
declare t text; col text;
begin
 foreach t in array array['users','memberships','sessions','attempts','audit'] loop
   execute format('alter table loto.%I enable row level security',t);
   execute format('create policy organization on loto.%I to loto_api using (org=loto.org()) with check (org=loto.org())',t);
 end loop;
 foreach t in array array['companies','seeds','changes','years','entries','imports'] loop
   col:=case when t='companies' then 'id' else 'company' end;
   execute format('alter table loto.%I enable row level security',t);
   execute format('create policy read_books on loto.%I for select to loto_api using (org=loto.org() and loto.allowed(%I,false))',t,col);
   execute format('create policy write_books on loto.%I for all to loto_api using (org=loto.org() and loto.allowed(%I,true)) with check (org=loto.org() and loto.allowed(%I,true))',t,col,col);
 end loop;
end $$;
revoke all on all tables in schema loto from public;
revoke all on all functions in schema loto from public;
grant execute on function loto.org(),loto.allowed(text,boolean) to loto_api;
grant select,insert,update on loto.users,loto.companies to loto_api;
grant select,insert,delete on loto.sessions,loto.memberships to loto_api;
grant select,insert,update,delete on loto.attempts,loto.entries to loto_api;
grant select,insert,update on loto.years to loto_api;
grant select,insert on loto.audit,loto.seeds,loto.changes to loto_api;
grant select on loto.movements to loto_api;
grant usage,select on all sequences in schema loto to loto_api;
