import { and, asc, desc, eq, sql } from "drizzle-orm";
import { type DbTransactionType, db } from "../../db";
import { pluginsEntity } from "../../db/schema";

type Conn = DbTransactionType | typeof db;
export type PluginRecord = typeof pluginsEntity.$inferSelect;
export type PluginInsert = typeof pluginsEntity.$inferInsert;

/** newest install or upgrade first; a stable order, so the page does not shuffle on a scan (#1165) */
export const listPluginRows = (projectId: string, tx: Conn = db) =>
	tx
		.select()
		.from(pluginsEntity)
		.where(eq(pluginsEntity.projectId, projectId))
		.orderBy(desc(pluginsEntity.updatedAt), asc(pluginsEntity.name));

export async function getPluginRow(projectId: string, name: string, tx: Conn = db) {
	const [row] = await tx
		.select()
		.from(pluginsEntity)
		.where(and(eq(pluginsEntity.projectId, projectId), eq(pluginsEntity.name, name)));
	return row as PluginRecord | undefined;
}

export async function insertPluginRow(values: PluginInsert, tx: Conn = db) {
	const [row] = await tx.insert(pluginsEntity).values(values).returning();
	return row!;
}

/**
 * `updatedAt` is when the plugin was installed or upgraded (it orders the list), so a
 * write keeps it unless the caller passes a new one: a scan or an approval is not an upgrade.
 */
export async function updatePluginRow(id: string, values: Partial<PluginInsert>, tx: Conn = db) {
	const [row] = await tx
		.update(pluginsEntity)
		.set({ updatedAt: sql`${pluginsEntity.updatedAt}`, ...values })
		.where(eq(pluginsEntity.id, id))
		.returning();
	return row!;
}
