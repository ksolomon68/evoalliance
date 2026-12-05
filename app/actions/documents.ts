"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import crypto from "crypto";
import path from "path";
import fs from "fs/promises";
import { queryOne, execute } from "@/lib/db/mysql";
import { requireOrg, getCurrentUser } from "@/lib/auth/session";
import { canEditMembers, canDeleteMembers } from "@/lib/auth/permissions";
import { logAuditEvent } from "@/lib/security/audit";

export type FormState = { error?: string; success?: boolean } | undefined;

const CategorySchema = z.enum([
  "governing",
  "minutes",
  "financial",
  "policies",
  "capability_statement",
  "readiness_guide",
  "other",
]);

const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_EXTENSIONS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".txt",
  ".csv",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
]);

const UPLOAD_BASE_DIR = path.resolve(process.cwd(), "uploads", "documents");

export async function uploadDocument(
  _prevState: FormState,
  formData: FormData
): Promise<FormState> {
  const org = await requireOrg();
  if (!canEditMembers(org.role)) {
    return { error: "You don't have permission to upload documents." };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a file to upload." };
  }

  if (file.size > MAX_FILE_BYTES) {
    return { error: "File exceeds the 25 MB upload limit." };
  }

  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      error:
        "Unsupported file type. Allowed formats: PDF, Office documents, CSV/TXT, PNG, JPG, WEBP.",
    };
  }

  const titleRaw = formData.get("title");
  const title =
    typeof titleRaw === "string" && titleRaw.trim() ? titleRaw.trim() : file.name;

  const parsedCategory = CategorySchema.safeParse(formData.get("category"));
  const category = parsedCategory.success ? parsedCategory.data : "other";

  const user = await getCurrentUser();
  const documentId = crypto.randomUUID();
  const safeBaseName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
  const uniqueFileName = `${crypto.randomUUID()}-${safeBaseName}`;
  const relativePath = `${org.id}/${uniqueFileName}`;
  const targetDir = path.resolve(UPLOAD_BASE_DIR, org.id);
  const targetFilePath = path.resolve(targetDir, uniqueFileName);

  if (!targetFilePath.startsWith(UPLOAD_BASE_DIR + path.sep)) {
    return { error: "Invalid file destination." };
  }

  try {
    await fs.mkdir(targetDir, { recursive: true });
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(targetFilePath, buffer);

    await execute(
      `INSERT INTO documents (
        id, org_id, title, category, file_path, file_name, file_size, content_type, uploaded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        documentId,
        org.id,
        title,
        category,
        relativePath,
        file.name,
        file.size,
        file.type || "application/octet-stream",
        user?.id ?? null,
      ]
    );

    await logAuditEvent({
      orgId: org.id,
      actorUserId: user?.id ?? null,
      action: "documents.uploaded",
      entityType: "document",
      entityId: documentId,
      metadata: { category, size: file.size },
    });
  } catch (error: any) {
    console.error("Document upload error:", error);
    try {
      await fs.unlink(targetFilePath);
    } catch {}
    return { error: error?.message || "Could not upload document." };
  }

  revalidatePath("/documents");
  redirect("/documents");
}

export async function deleteDocument(documentId: string) {
  const org = await requireOrg();
  if (!canDeleteMembers(org.role)) return;

  const doc = await queryOne<{ file_path: string }>(
    "SELECT file_path FROM documents WHERE id = ? AND org_id = ?",
    [documentId, org.id]
  );

  if (!doc) return;

  const fullPath = path.resolve(UPLOAD_BASE_DIR, doc.file_path);
  if (fullPath.startsWith(UPLOAD_BASE_DIR + path.sep)) {
    try {
      await fs.unlink(fullPath);
    } catch (err) {
      console.warn("Could not delete file from disk:", err);
    }
  }

  await execute("DELETE FROM documents WHERE id = ? AND org_id = ?", [
    documentId,
    org.id,
  ]);

  revalidatePath("/documents");
}
