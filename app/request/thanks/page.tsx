import Link from "next/link";

export default function ThanksPage() {
  return (
    <div className="space-y-4 rounded-lg border border-border bg-surface p-8 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Thanks, we got it</h1>
      <p className="text-muted">
        Your request is in our CRM. When the team moves it forward, HubSpot notifies this app and the change shows up
        in the activity log.
      </p>
      <div className="flex justify-center gap-4 pt-2 text-sm">
        <Link href="/activity" className="text-accent hover:underline">
          See live activity
        </Link>
        <Link href="/" className="text-muted hover:text-foreground">
          Back home
        </Link>
      </div>
    </div>
  );
}
