import { NextResponse } from "next/server";
import { assertUser } from "@/lib/api-auth";
import { connectDB } from "@/lib/db";
import { uploadImageBuffer } from "@/lib/cloudinary";
import { listAccessibleStayIds } from "@/lib/stay-access";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export async function POST(req: Request) {
  const { user, response } = await assertUser();
  if (response || !user) return response!;
  await connectDB();
  const ids = await listAccessibleStayIds(user.id);
  if (!ids.length) {
    return NextResponse.json({ error: "No stay account found." }, { status: 403 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file is required." }, { status: 400 });
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "Image must be 8MB or smaller." }, { status: 400 });
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    const uploaded = await uploadImageBuffer(buffer, "house-in-hand/stays");
    return NextResponse.json({ url: uploaded.url, publicId: uploaded.publicId });
  } catch (err) {
    console.error("Stay upload failed:", err);
    return NextResponse.json({ error: "Upload failed." }, { status: 502 });
  }
}
