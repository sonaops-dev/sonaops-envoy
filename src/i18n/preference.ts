"use server";

import { cookies } from "next/headers";
import { isLocale, localeCookie } from "./locales";

export async function setLocalePreference(value: string) {
  const store = await cookies();
  if (value === "browser") {
    store.delete(localeCookie);
    return;
  }
  if (!isLocale(value)) throw new Error("Invalid locale");
  store.set(localeCookie, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
