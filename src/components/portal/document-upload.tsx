"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const maxFileSize = 10 * 1024 * 1024;
const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);
const fileExtensions: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

export function DocumentUpload({ applicationId, studentId }: { applicationId: string; studentId: string }) {
  const [state, setState] = useState<"idle" | "uploading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();

  async function uploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const file = formData.get("file");
    if (!(file instanceof File) || file.size < 1 || file.size > maxFileSize || !allowedTypes.has(file.type)) {
      setState("error");
      setMessage("Choose a PDF, JPG, or PNG file up to 10 MB.");
      return;
    }

    setState("uploading");
    setMessage("");
    try {
      const supabase = createSupabaseBrowserClient();
      const documentId = crypto.randomUUID();
      const path = `${studentId}/${applicationId}/${documentId}.${fileExtensions[file.type]}`;
      const { error: uploadError } = await supabase.storage.from("student-documents").upload(path, file, {
        contentType: file.type,
        upsert: false,
      });
      if (uploadError) throw uploadError;

      const { error: recordError } = await supabase.from("application_documents").insert({
        application_id: applicationId,
        uploaded_by: studentId,
        storage_path: path,
        original_name: file.name.slice(0, 255),
        mime_type: file.type,
        size_bytes: file.size,
        document_type: String(formData.get("document_type") ?? "other"),
      });

      if (recordError) {
        await supabase.storage.from("student-documents").remove([path]);
        throw recordError;
      }

      formRef.current?.reset();
      setState("success");
      setMessage("Document uploaded securely.");
      router.refresh();
    } catch {
      setState("error");
      setMessage("Upload failed. Please try again.");
    }
  }

  return <form ref={formRef} className="portal-upload-form" onSubmit={uploadDocument}>
    <label className="admin-field"><span>Document type</span><select name="document_type" defaultValue="transcript"><option value="passport">Passport</option><option value="transcript">Transcript</option><option value="certificate">Certificate</option><option value="language_test">Language test</option><option value="other">Other</option></select></label>
    <label className="admin-field"><span>Choose file</span><input name="file" type="file" accept="application/pdf,image/jpeg,image/png" required /></label>
    <button className="admin-button" type="submit" disabled={state === "uploading"}>{state === "uploading" ? "Uploading…" : "Upload document"}</button>
    {message && <p role={state === "error" ? "alert" : "status"} className={state === "error" ? "admin-alert" : "admin-success"}>{message}</p>}
  </form>;
}
