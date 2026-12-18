import type { Metadata } from "next";
import { RequestWizard } from "@/components/request/wizard";

export const metadata: Metadata = { title: "Request a quote" };

export default function RequestPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Request a quote</h1>
        <p className="text-sm text-muted">Four short steps. Nothing is sent until you confirm.</p>
      </div>
      <RequestWizard />
    </div>
  );
}
