export function GET() {
  // Remote browsers cannot mount the Linux filesystem path exposed by
  // Next.js automatic DevTools workspaces.
  return new Response(null, { status: 404 });
}
