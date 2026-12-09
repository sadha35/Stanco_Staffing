"use client";

import React, { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, ExternalLink, FileText, X, User, Calendar, HardDrive } from "lucide-react";
import { formatFileSize } from "@/lib/utils";
import { Button } from "./ui/primitives";

export interface CvAttachmentPreview {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByName?: string | null;
  createdAt?: string | Date;
  candidateName?: string;
  candidateCode?: string;
  localObjectUrl?: string; // Used for pre-upload preview before submitting
}

export function CvPreviewModal({
  attachment,
  onClose,
}: {
  attachment: CvAttachmentPreview | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!attachment) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [attachment, onClose]);

  const inlineUrl = attachment
    ? attachment.localObjectUrl || `/api/attachments/${attachment.id}`
    : "";
  const downloadUrl = attachment
    ? attachment.localObjectUrl || `/api/attachments/${attachment.id}?download=1`
    : "";

  const isPdf =
    attachment?.mimeType?.includes("pdf") ||
    attachment?.originalName?.toLowerCase().endsWith(".pdf");
  const isImage =
    attachment?.mimeType?.startsWith("image/") ||
    /\.(png|jpg|jpeg)$/i.test(attachment?.originalName || "");

  return (
    <AnimatePresence>
      {attachment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0A1929]/75 backdrop-blur-xs"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18 }}
            className="relative z-10 w-full max-w-4xl h-[86vh] bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-3.5 bg-[#102840] text-white flex flex-wrap items-center justify-between gap-3 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#FFCB05]/15 text-[#FFCB05] flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold break-words">
                    {attachment.candidateName
                      ? `${attachment.candidateName}${attachment.candidateCode ? ` (${attachment.candidateCode})` : ""}`
                      : "CV Preview"}
                  </div>
                  <div className="text-xs text-slate-300 break-all">{attachment.originalName}</div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!attachment.localObjectUrl && (
                  <a
                    href={inlineUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Open Tab</span>
                  </a>
                )}
                <a
                  href={downloadUrl}
                  download={attachment.originalName}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFCB05] hover:bg-[#E6B600] text-[#102840] text-xs font-bold transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition"
                  aria-label="Close CV preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Metadata strip */}
            <div className="px-5 py-2.5 bg-muted/50 border-b border-border flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5" />
                {formatFileSize(attachment.sizeBytes)}
              </span>
              {attachment.uploadedByName && (
                <span className="inline-flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" />
                  Uploaded by <strong className="text-foreground">{attachment.uploadedByName}</strong>
                </span>
              )}
              {attachment.createdAt && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  {new Date(attachment.createdAt).toLocaleString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              )}
              {attachment.localObjectUrl && (
                <span className="px-2 py-0.5 rounded-full bg-[#FFCB05]/20 text-[#9A7800] dark:text-[#FFCB05] font-semibold text-[11px]">
                  Local Pre-Upload Preview
                </span>
              )}
            </div>

            {/* Body Preview */}
            <div className="flex-1 bg-slate-100 dark:bg-[#0A1929] overflow-auto flex items-center justify-center p-3">
              {isPdf ? (
                <iframe
                  src={inlineUrl}
                  title={`CV Preview - ${attachment.originalName}`}
                  className="w-full h-full rounded-xl border border-border bg-white"
                />
              ) : isImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={inlineUrl}
                  alt={attachment.originalName}
                  className="max-w-full max-h-full object-contain rounded-xl shadow-lg border border-border bg-white"
                />
              ) : (
                <div className="max-w-md w-full bg-card border border-border rounded-2xl p-8 text-center shadow-card space-y-4">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-[#102840]/10 dark:bg-[#FFCB05]/15 text-[#102840] dark:text-[#FFCB05] flex items-center justify-center">
                    <FileText className="w-7 h-7" />
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-foreground">
                      Word Document Ready
                    </h4>
                    <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                      Inline browser preview is supported for PDF and image CVs. Download{" "}
                      <strong className="text-foreground">{attachment.originalName}</strong> to inspect
                      this Word document in full fidelity.
                    </p>
                  </div>
                  <div className="flex justify-center">
                    <a href={downloadUrl} download={attachment.originalName}>
                      <Button variant="gold" size="md">
                        <Download className="w-4 h-4" />
                        Download CV ({formatFileSize(attachment.sizeBytes)})
                      </Button>
                    </a>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
