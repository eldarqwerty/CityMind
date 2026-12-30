/** Checks the Supabase migration on a temporary local PostgreSQL: npm run test:db */
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, chownSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { advance, createCity, reduce } from "../../sim/engine";
import { findSites } from "../../sim/scenario";
import type { CityState } from "../../sim/types";

const root = "/usr/lib/postgresql", bin = process.env.PG_BIN ?? (existsSync(root) ? join(root, readdirSync(root).toSorted().at(-1)!, "bin") : "");
if (!bin) { console.error("PostgreSQL was not found. Set PG_BIN to its bin directory."); process.exit(1); }
const dir = mkdtempSync(join(tmpdir(), "citymind-pg-")), data = join(dir, "data");
// PostgreSQL refuses to run as root
const id = process.getuid?.() === 0 ? { uid: Number(execFileSync("id", ["-u", "postgres"])), gid: Number(execFileSync("id", ["-g", "postgres"])) } : {};
if (id.uid) { chownSync(dir, id.uid, id.gid!); chmodSync(dir, 0o755); }
const run = (cmd: string, args: string[]) => execFileSync(join(bin, cmd), args, { ...id, cwd: dir, stdio: "pipe" });
const psql = (sql: string) => spawnSync(join(bin, "psql"), ["-h", dir, "-U", "postgres", "-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1"], { ...id, cwd: dir, input: sql, encoding: "utf8", maxBuffer: 1e8 });
const ok = (sql: string) => { const r = psql(sql); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
const fails = (sql: string, pattern: RegExp) => { const r = psql(sql); assert.notEqual(r.status, 0, "expected a refusal"); assert.match(r.stderr, pattern); };
const A = "00000000-0000-4000-8000-00000000000a", B = "00000000-0000-4000-8000-00000000000b";
const as = (user: string | null, sql: string) => `set role ${user ? "authenticated" : "anon"}; set request.jwt.claim.sub = '${user ?? ""}'; ${sql}`;
const save = (s: CityState, expected: number, slot = "main") => `select ok, revision from save_city('${slot}', ${expected}, $city$${JSON.stringify(s)}$city$::jsonb, 'Test');`;
const tests: [string, () => void][] = [];
const it = (name: string, fn: () => void) => tests.push([name, fn]);

let city = createCity(7);
const site = findSites(city, "school", 1)[0];
for (const c of [{ type: "build", kind: "school", ...site }, { type: "policy", id: "greenCity", on: true }] as const) { const r = reduce(city, c.type === "build" ? { type: "build", kind: "school", x: site.x, z: site.z, rot: site.rot } : c); assert.ok(r.ok); city = r.state; }
city = advance(city, 14);

it("creates a profile with the account", () => { ok(`insert into auth.users values ('${A}'), ('${B}');`); assert.equal(ok(as(A, "select count(*) from profiles;")), "1"); });
it("saves a city with its records", () => {
  assert.equal(ok(as(A, save(city, 0))), "t|1");
  assert.equal(ok(as(A, "select count(*) from buildings;")), "1");
  assert.equal(ok(as(A, "select count(*) from districts;")), "10");
  assert.equal(ok(as(A, "select string_agg(key, ',' order by id) from policy_history;")).split(",").length, city.decisions.length);
  assert.deepEqual(JSON.parse(ok(as(A, "select state from cities;"))), city);
});
it("updates by revision and refuses an outdated one", () => {
  const next = advance(city, 2);
  assert.equal(ok(as(A, save(next, 1))), "t|2");
  assert.equal(ok(as(A, save(city, 1))), "f|2");
  assert.equal(ok(as(A, save(city, 0))), "f|2");
  assert.equal(ok(as(A, "select month from cities;")), String(next.month));
  assert.equal(ok(as(A, "select from_month || '-' || to_month from simulation_sessions order by id desc limit 1;")), "14-16");
});
it("accepts cities of the previous format", () => {
  const { land: _, ...third } = city, { mayor: __, requests: ___, ledger: { trade: ____, resources: _____, ...ledger }, ...rest } = third;
  assert.equal(ok(as(A, save({ ...rest, ledger, schema: 2 } as unknown as CityState, 0, "older"))), "t|1");
  assert.equal(ok(as(A, "select string_agg(schema_version::text, ',' order by slot) from cities;")), "4,2");
  assert.equal(ok(as(A, save({ ...third, schema: 3 } as unknown as CityState, 1, "older"))), "t|2");
  assert.equal(ok(as(A, save(city, 2, "older"))), "t|3");
  assert.equal(ok(as(A, "select schema_version from cities where slot = 'older';")), "4");
  ok(as(A, "delete from cities where slot = 'older';"));
});
it("keeps owners apart", () => {
  assert.equal(ok(as(B, "select count(*) from cities;")), "0");
  assert.equal(ok(as(B, "update cities set name = 'x' returning 1;")), "");
  assert.equal(ok(as(B, "delete from buildings returning 1;")), "");
  assert.equal(ok(as(B, "select (select count(*) from districts) + (select count(*) from policy_history) + (select count(*) from simulation_sessions) + (select count(*) from profiles where id <> auth.uid());")), "0");
  fails(as(B, `insert into cities (user_id, slot, name, schema_version, month, population, cash, state) values ('${A}', 'x', 'x', 2, 0, 0, 0, '{}');`), /row-level security/);
  fails(as(B, `insert into policy_history (city_id, user_id, month, type, key, source) values ((select id from cities limit 1), '${A}', 0, 'a', 'b', 'user');`), /row-level security|null value/);
  assert.equal(ok(as(B, save(city, 0))), "t|1");
  assert.equal(ok(as(A, "select count(*) from cities;")), "1");
});
it("does not let one owner attach rows to a city of another", () => {
  const foreign = ok(`select id from cities where user_id = '${A}';`);
  fails(as(B, `insert into buildings (city_id, building_id, kind, district, x, z, w, d, started_month) values ('${foreign}', 'u99', 'park', 0, 0, 0, 1, 1, 0);`), /foreign key/);
});
it("gives nothing to an anonymous visitor", () => {
  for (const t of ["profiles", "cities", "simulation_sessions", "buildings", "districts", "policy_history", "scenario_snapshots", "ai_reports"]) fails(as(null, `select * from ${t};`), /permission denied/);
  fails(as(null, save(city, 0)), /permission denied/);
});
it("does not let a signed-in user empty a table", () => { for (const t of ["cities", "buildings", "profiles"]) fails(as(A, `truncate ${t} cascade;`), /permission denied/); });
it("rejects an unknown format and too many saves", () => {
  fails(as(A, "select * from save_city('other', 0, '{\"schema\":4,\"districts\":[]}');"), /Unknown city format/);
  for (let i = 0; i < 20; i++) assert.equal(ok(as(A, save(city, 0, "slot-" + i))), "t|1");
  fails(as(A, save(city, 0, "slot-20")), /Too many saves/);
});
it("stores reports and snapshots for the owner only", () => {
  ok(as(A, "insert into ai_reports (month, question, mode, payload) values (1, 'q', 'local', '{}'); insert into scenario_snapshots (title, model_version, months, payload) values ('t', 1, 120, '{}');"));
  assert.equal(ok(as(B, "select (select count(*) from ai_reports) + (select count(*) from scenario_snapshots);")), "0");
});
it("removes everything with the account", () => { ok(`delete from auth.users where id = '${A}';`); assert.equal(ok(`select (select count(*) from cities where user_id = '${A}') + (select count(*) from buildings where user_id = '${A}') + (select count(*) from ai_reports);`), "0"); });

const S = "s".repeat(64), P = "p".repeat(64), kv = (sql: string) => as(null, sql);
it("keeps the storage of the site behind a secret", () => {
  ok(`insert into private.kv_spaces values ('live', sha256('${S}')), ('test', sha256('${P}'));`);
  assert.equal(ok(kv(`select kv_write('${S}', 'a', '{"b":1,"a":2}');`)), "t");
  assert.equal(ok(kv(`select kv_write('${S}', 'a', '{}');`)), "f");
  assert.equal(ok(kv(`select rev, value from kv_read('${S}', 'a');`)), '1|{"b":1,"a":2}');
  assert.equal(ok(kv(`select kv_write('${S}', 'a', '3', 1);`)), "t");
  assert.equal(ok(kv(`select kv_write('${S}', 'a', '4', 1);`)), "f");
  assert.equal(ok(kv(`select rev, value from kv_read('${S}', 'a');`)), "2|3");
  assert.equal(ok(kv(`select count(*) from kv_read('${P}', 'a');`)), "0");
  ok(kv(`select kv_remove('${P}', 'a');`));
  assert.equal(ok(kv(`select count(*) from kv_read('${S}', 'a');`)), "1");
  for (const wrong of ["'wrong'", "''", "null"]) for (const f of [`* from kv_read(${wrong}, 'a')`, `kv_write(${wrong}, 'a', '1')`, `kv_remove(${wrong}, 'a')`]) fails(kv(`select ${f};`), /Not allowed/);
  for (const u of [null, B]) for (const t of ["kv", "kv_spaces"]) fails(as(u, `select * from private.${t};`), /permission denied/);
  fails(as(B, `select * from kv_read('${S}', 'a');`), /permission denied/);
  ok(kv(`select kv_remove('${S}', 'a');`));
  assert.equal(ok(kv(`select count(*) from kv_read('${S}', 'a');`)), "0");
});

let failed = 0;
try {
  run("initdb", ["-D", data, "-U", "postgres", "-A", "trust", "--no-sync"]);
  writeFileSync(join(data, "postgresql.auto.conf"), `listen_addresses = ''\nunix_socket_directories = '${dir}'\nfsync = off\n`);
  run("pg_ctl", ["-D", data, "-w", "-l", join(dir, "log"), "start"]);
  ok(readFileSync(new URL("./setup.sql", import.meta.url), "utf8"));
  for (const f of readdirSync(new URL("../../supabase/migrations", import.meta.url)).toSorted()) ok(readFileSync(new URL("../../supabase/migrations/" + f, import.meta.url), "utf8"));
  for (const [name, fn] of tests) { try { fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + (e as Error).message.slice(0, 600)); } }
} finally {
  try { run("pg_ctl", ["-D", data, "-m", "immediate", "stop"]); } catch { /* it did not start */ }
  rmSync(dir, { recursive: true, force: true });
}
console.log(`${tests.length - failed} of ${tests.length} passed`);
process.exit(failed ? 1 : 0);
