import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/server/admin-auth";
import { sameOrigin } from "@/lib/server/request-security";
import { getSupabaseAdmin } from "@/lib/server/supabase";

export const runtime = "nodejs";

// Postage receipts and labels hold customer addresses, so they share the private "invoices" bucket and are streamed only to the admin.
const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = [
  { magic: (b: Buffer) => b.subarray(0, 5).toString() === "%PDF-", ext: "pdf", type: "application/pdf" },
  { magic: (b: Buffer) => b[0] === 0x89 && b.subarray(1, 4).toString() === "PNG", ext: "png", type: "image/png" },
  { magic: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff, ext: "jpg", type: "image/jpeg" },
];

export async function GET(req: Request) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing order id" }, { status: 400 });
  const supabase = getSupabaseAdmin();
  const { data: order } = await supabase.from("orders").select("postage_receipt_path").eq("id", id).single();
  if (!order?.postage_receipt_path) return NextResponse.json({ error: "No postage receipt for this order" }, { status: 404 });
  const { data, error } = await supabase.storage.from("invoices").download(order.postage_receipt_path);
  if (error || !data) return NextResponse.json({ error: error?.message ?? "Could not load receipt" }, { status: 500 });
  const ext = order.postage_receipt_path.split(".").pop();
  const type = TYPES.find((candidate) => candidate.ext === ext)?.type ?? "application/octet-stream";
  return new Response(data, { headers: { "Content-Type": type, "Content-Disposition": "inline", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function POST(req: Request) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!sameOrigin(req)) return NextResponse.json({ error: "Invalid request" }, { status: 403 });
  const form = await req.formData();
  const id = String(form.get("id") ?? "");
  const file = form.get("file");
  if (!id || !(file instanceof File)) return NextResponse.json({ error: "Choose a PDF, PNG or JPG receipt" }, { status: 400 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const kind = TYPES.find((candidate) => candidate.magic(bytes));
  if (bytes.length > MAX_BYTES || !kind) return NextResponse.json({ error: "Use a PDF, PNG or JPG receipt under 4MB" }, { status: 400 });
  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase.from("orders").select("postage_receipt_path").eq("id", id).single();
  if (!existing) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  const path = `orders/${id}/${randomUUID()}.${kind.ext}`;
  const { error: uploadError } = await supabase.storage.from("invoices").upload(path, bytes, { contentType: kind.type, upsert: false });
  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 });
  const { data, error } = await supabase.from("orders").update({ postage_receipt_path: path, updated_at: new Date().toISOString() }).eq("id", id).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (existing.postage_receipt_path) await supabase.storage.from("invoices").remove([existing.postage_receipt_path]);
  await supabase.from("admin_audit_log").insert({ action: "order.postage_receipt", target_type: "order", target_id: id, details: { path } });
  return NextResponse.json({ order: data });
}
