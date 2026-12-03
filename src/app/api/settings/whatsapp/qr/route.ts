import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const BRIDGE_URL = process.env.WHATSAPP_BRIDGE_URL || "http://localhost:8080";
const BRIDGE_INSTANCE = process.env.WHATSAPP_BRIDGE_INSTANCE || "pulso-whatsapp";

export async function GET() {
  try {
    const res = await fetch(`${BRIDGE_URL}/qr-data`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) {
      return NextResponse.json({ state: "offline" });
    }
    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ state: "offline" });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    if (body.action === "logout") {
      const res = await fetch(`${BRIDGE_URL}/instance/logout/${BRIDGE_INSTANCE}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(3000),
      });
      return NextResponse.json({ ok: res.ok });
    }
    return NextResponse.json({ ok: false, error: "invalid_action" }, { status: 400 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
