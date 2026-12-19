import { NextResponse } from "next/server";
import path from "path";
import fs from "fs/promises";
import { queryOne } from "@/lib/db/mysql";
import { getCurrentMember } from "@/lib/auth/session";
import { getTeamAccess } from "@/lib/teams/access";
import { canReadTeamFile, type TeamFileVisibility } from "@/lib/teams/files";

const BASE = path.resolve(process.cwd(), "uploads", "teams");

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const member = await getCurrentMember();
  if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const file = await queryOne<{
    pursuit_id: string; file_path: string; file_name: string; content_type: string | null;
    visibility: TeamFileVisibility; uploaded_by_member_id: string;
  }>("SELECT pursuit_id, file_path, file_name, content_type, visibility, uploaded_by_member_id FROM team_files WHERE id = ?", [id]);
  // Same 404 for "missing" and "forbidden" so file ids cannot be probed.
  if (!file) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const access = await getTeamAccess(file.pursuit_id, member);
  if (!access || !canReadTeamFile(file, { memberId: member.id, role: access.role })) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const full = path.resolve(BASE, file.file_path);
  if (!full.startsWith(BASE + path.sep)) return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  try {
    const buf = await fs.readFile(full);
    return new NextResponse(buf, {
      headers: {
        "Content-Type": "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(file.file_name)}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "File missing from storage" }, { status: 404 });
  }
}
