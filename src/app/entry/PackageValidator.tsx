"use client";

import { useState } from "react";
import { validateContextPackage } from "@/lib/context-package";

export function PackageValidator() {
  const [result, setResult] = useState("");
  async function check(file: File | undefined) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setResult("Preview checker supports JSON files up to 5 MB.");
      return;
    }
    try {
      const report = validateContextPackage(JSON.parse(await file.text()));
      setResult(report.valid ? "Structure valid: " + report.itemCount + " items. Ownership and deployment are not verified." : report.issues.slice(0, 50).map(i => i.path + ": " + i.message).join("\n"));
    } catch {
      setResult("Could not read a valid package JSON file.");
    }
  }
  return (
    <section className="mt-8 rounded-xl border border-gray-800 p-6 space-y-4">
      <h2 className="text-2xl font-bold">Context Package validator</h2>
      <p className="text-gray-400">Check a v1 JSON bundle containing manifest, index and items. Validation runs locally in your browser; no files are uploaded.</p>
      <input aria-label="Select Context Package JSON" type="file" accept=".json,application/json" onChange={e => void check(e.target.files?.[0])} className="block max-w-full text-sm" />
      {result && <pre role="status" className="whitespace-pre-wrap break-words text-sm text-gray-300">{result}</pre>}
    </section>
  );
}
