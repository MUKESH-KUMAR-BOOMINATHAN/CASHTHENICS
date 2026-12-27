import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";

const db = new PGlite();
try {
  const files = readdirSync("db/migration").filter(f => /^V\d+__.*\.sql$/.test(f))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  for (const file of files) {
    await db.exec(readFileSync("db/migration/" + file, "utf8"));
    console.log(file);
    if (file.startsWith("V3__")) {
      await db.exec("INSERT INTO users(email,password_hash,created_at) VALUES ('fixture@example.com','unused',now())");
    }
  }
  await db.exec(`
    INSERT INTO credits(user_id,client_id,amount,kind,received_on) VALUES (1,'fixture',1000.25,'Bonus',current_date);
    INSERT INTO budget_openings(user_id,started_on,mode,amount,adjustment) VALUES (1,current_date,'balance',9000,-6000);
  `);
  const result = await db.query("SELECT (o.amount + c.amount - 500.75)::text AS balance FROM credits c JOIN budget_openings o USING(user_id)");
  assert.deepEqual(result.rows, [{ balance: "9499.50" }]);
  await db.exec("DELETE FROM users WHERE id = 1");
  for (const table of ["credits", "budget_openings"]) {
    assert.deepEqual((await db.query("SELECT * FROM " + table)).rows, []);
  }
  console.log("Migration and cascade checks passed");
} finally {
  await db.close();
}
