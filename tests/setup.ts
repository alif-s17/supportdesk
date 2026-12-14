import "dotenv/config";

// Defaults so unit and route tests never depend on a developer's local .env.
process.env.DATABASE_URL ??=
  "postgresql://supportdesk:supportdesk@localhost:5432/supportdesk_test";
process.env.AUTH_SECRET ??= "test-only-secret-not-used-in-production";
process.env.NEXT_TELEMETRY_DISABLED ??= "1";
