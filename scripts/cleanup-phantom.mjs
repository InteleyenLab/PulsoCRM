import postgres from "postgres";

const sql = postgres("postgresql://postgres:123456@127.0.0.1:5432/vocero");

async function main() {
  const deleted = await sql`DELETE FROM message WHERE text = 'Mensaje recibido'`;
  console.log("Mensajes 'Mensaje recibido' eliminados:", deleted.count);
  await sql.end();
}

main().catch(console.error);
