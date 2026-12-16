import "server-only";
import { Auth0Client } from "@auth0/nextjs-auth0/server";
import { auth0Options } from "./auth0-options";

export const auth0 = new Auth0Client(auth0Options);
