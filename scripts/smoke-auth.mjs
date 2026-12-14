#!/usr/bin/env node
/**
 * End-to-end smoke test for the auth flow.
 *
 * Requires the app to be running (npm run dev) and the database to be seeded.
 *   node scripts/smoke-auth.mjs
 *   BASE_URL=http://127.0.0.1:3000 node scripts/smoke-auth.mjs
 *
 * Exits non-zero when an expectation fails.
 */
const baseUrl = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const customerEmail = process.env.SMOKE_EMAIL ?? "customer@supportdesk.test";
const customerPassword = process.env.SMOKE_PASSWORD ?? "Customer123!";

let failures = 0;

function check(label, condition, detail = "") {
  const ok = Boolean(condition);
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
}

function cookieJar() {
  const jar = new Map();
  return {
    /** Absorbs Set-Cookie headers from a response. */
    capture(response) {
      const raw = response.headers.getSetCookie?.() ?? [];
      for (const cookie of raw) {
        const [pair] = cookie.split(";");
        const index = pair.indexOf("=");
        if (index > 0) {
          jar.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
        }
      }
    },
    header() {
      return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    },
  };
}

async function postJson(path, body) {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    redirect: "manual",
  });
}

async function getSession(jar) {
  const response = await fetch(`${baseUrl}/api/auth/session`, {
    headers: { cookie: jar.header() },
  });
  jar.capture(response);
  return response.json();
}

async function signIn(jar, email, password) {
  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`);
  jar.capture(csrfResponse);
  const { csrfToken } = await csrfResponse.json();

  const response = await fetch(`${baseUrl}/api/auth/callback/credentials`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      cookie: jar.header(),
    },
    body: new URLSearchParams({
      email,
      password,
      csrfToken,
      callbackUrl: `${baseUrl}/tickets`,
    }),
    redirect: "manual",
  });
  jar.capture(response);

  return response;
}

async function main() {
  const unique = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const newEmail = `smoke-${unique}@supportdesk.test`;
  const newPassword = "Passw0rd!";

  const health = await fetch(`${baseUrl}/`);
  check("app is reachable", health.ok, `${health.status}`);

  // Registration
  const created = await postJson("/api/auth/register", {
    name: "Smoke Tester",
    email: newEmail,
    password: newPassword,
  });
  const createdBody = await created.json().catch(() => null);
  check("registration returns 201", created.status === 201, `${created.status}`);
  check(
    "registration never returns ADMIN",
    createdBody?.user?.role === "CUSTOMER",
    createdBody?.user?.role,
  );
  check(
    "registration does not leak the password hash",
    !JSON.stringify(createdBody ?? {}).includes("passwordHash"),
  );

  const duplicate = await postJson("/api/auth/register", {
    name: "Smoke Tester",
    email: newEmail,
    password: newPassword,
  });
  check("duplicate email returns 409", duplicate.status === 409, `${duplicate.status}`);

  const invalid = await postJson("/api/auth/register", {
    name: "X",
    email: "not-an-email",
    password: "short",
  });
  check("invalid registration returns 400", invalid.status === 400, `${invalid.status}`);

  // Sign in with the seeded customer
  const jar = cookieJar();
  const loginResponse = await signIn(jar, customerEmail, customerPassword);
  check(
    "sign-in redirects to the callback URL",
    loginResponse.status === 302,
    `${loginResponse.status}`,
  );

  const session = await getSession(jar);
  check("session identifies the user", session?.user?.email === customerEmail, session?.user?.email);
  check("session carries the role", session?.user?.role === "CUSTOMER", session?.user?.role);
  check("session carries the user id", typeof session?.user?.id === "string");

  // Wrong password must not create a session
  const badJar = cookieJar();
  await signIn(badJar, customerEmail, "WrongPassword123");
  const badSession = await getSession(badJar);
  check("wrong password yields no session", badSession === null || badSession?.user === null || !badSession?.user);

  // Sign out clears the session
  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`);
  jar.capture(csrfResponse);
  const { csrfToken } = await csrfResponse.json();
  const signOutResponse = await fetch(`${baseUrl}/api/auth/signout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      cookie: jar.header(),
    },
    body: new URLSearchParams({ csrfToken, callbackUrl: `${baseUrl}/` }),
    redirect: "manual",
  });
  jar.capture(signOutResponse);
  const afterSignOut = await getSession(jar);
  check("sign out clears the session", !afterSignOut?.user);

  console.log(
    `\n${failures === 0 ? "All checks passed." : `${failures} check(s) failed.`}`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("Smoke test crashed:", error);
  process.exit(1);
});
