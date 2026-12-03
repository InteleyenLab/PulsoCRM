import postgres from "postgres";

const sql = postgres("postgresql://postgres:123456@127.0.0.1:5432/vocero");

async function main() {
  const rows = await sql`SELECT id, kind, question, answer, content FROM kb_entry`;
  console.log("KB entries:", rows.length);
  rows.forEach(r => console.log(r.kind, r.question || r.content?.slice(0, 50)));
  await sql.end();
}

main().catch(console.error);
