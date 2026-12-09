// The scanner (#861) against a real Postgres and NATS: a scan writes status,
// lastError and scannedAt on the row, clears a source error once the source is
// healthy, and the manual endpoints return the updated rows.
import { describe, expect, it } from "bun:test";
import { sha256Integrity } from "../sources/integrity";
import { call, service, setup, sql, version } from "./harness";

const bytes = new TextEncoder().encode("tarball");

async function plugin(integrity: string) {
	const s = await setup();
	const { registerPluginVersion } = await service();
	const { plugin } = await registerPluginVersion(s.project, {
		...version(s.name, integrity),
		location: `${s.project}/${s.name}/2026.10.2001.tgz`,
	});
	return { s, plugin };
}
const row = async (id: string) => (await sql`SELECT * FROM plugins WHERE id = ${id}`)[0];

describe("plugin scanner", () => {
	it("records a missing object, then clears it once the object is back", async () => {
		const { s, plugin: p } = await plugin(sha256Integrity(bytes));
		const first = await call(s.as, "POST", s.path("/scan"));
		expect(first.status).toBe(200);
		expect(first.body).toMatchObject({ status: "error" });
		expect(first.body.lastError).toContain("missing");
		expect((await row(p.id)).scanned_at).not.toBeNull();

		const { pluginObjects } = await import("../../../db/natsObjects");
		await (await pluginObjects()).put(p.location, bytes);
		const second = await call(s.as, "POST", s.path("/scan"));
		expect(second.body).toMatchObject({ status: "ok", lastError: null });
	});

	it("scans the whole project and returns every row", async () => {
		const { s } = await plugin("sha256-x");
		const res = await call(s.as, "POST", `/plugins/scan?projectId=${s.project}`);
		expect(res.status).toBe(200);
		expect(res.body).toHaveLength(1);
		expect(res.body[0].scannedAt).not.toBeNull();
	});

	it("lists newest install first and keeps that order and updated_at through a scan (#1165)", async () => {
		const { s, plugin: older } = await plugin("sha256-x");
		const { registerPluginVersion } = await service();
		const other = `acme/p${s.name.slice(6)}b`;
		const { plugin: newer } = await registerPluginVersion(s.project, {
			...version(other, "sha256-y"),
			location: `${s.project}/${other}/2026.10.2001.tgz`,
		});
		const order = async () =>
			(await call(s.as, "GET", `/plugins/list?projectId=${s.project}`)).body.map((p: any) => p.id);
		const before = await sql`SELECT id, updated_at FROM plugins WHERE project_id = ${s.project}`;

		expect(await order()).toEqual([newer.id, older.id]);
		await call(s.as, "POST", `/plugins/scan?projectId=${s.project}`);
		await call(s.as, "POST", `/plugins/scan?projectId=${s.project}`);
		expect(await order()).toEqual([newer.id, older.id]);
		const after = await sql`SELECT id, updated_at FROM plugins WHERE project_id = ${s.project}`;
		for (const r of before)
			expect(after.find((x: any) => x.id === r.id)?.updated_at).toEqual(r.updated_at);
	});

	it("is for creators", async () => {
		const { s } = await plugin("sha256-x");
		const res = await call({ ...s.as, role: "viewer" }, "POST", s.path("/scan"));
		expect(res.status).toBe(403);
	});
});
