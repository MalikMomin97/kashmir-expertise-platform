import path from "node:path";
/** Where this PC keeps the embedded database, files and test emails. */
export const dataDir = (...p: string[]) => path.join(/*turbopackIgnore: true*/ process.env.DATA_DIR ?? path.join(process.cwd(), ".data"), ...p);
