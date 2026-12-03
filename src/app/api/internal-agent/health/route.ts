export const dynamic = "force-dynamic";

/**
 * Healthcheck del agente interno nativo de PulsoCRM.
 * Responde con el shape esperado por `fetchBrainHealth`.
 */
export async function GET() {
  return Response.json(
    {
      ok: true,
      status: "ok",
      version: "2.7.0",
      name: "Agente Interno",
    },
    {
      headers: {
        "cache-control": "no-store",
      },
    }
  );
}
