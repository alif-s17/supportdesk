import type { DefaultSession } from "next-auth";

import type { Role } from "../generated/prisma/enums";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role;
    } & DefaultSession["user"];
  }

  interface User {
    role: Role;
  }
}

// Auth.js v5 types the callback token through @auth/core; augmenting
// "next-auth/jwt" alone would not reach the callbacks.
declare module "@auth/core/jwt" {
  interface JWT {
    id: string;
    role: Role;
  }
}
