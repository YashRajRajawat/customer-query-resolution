import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { pathToFileURL } from "node:url";

function isOrigin(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.origin === value &&
      !url.hostname.endsWith(".invalid") && url.hostname !== "localhost";
  } catch {
    return false;
  }
}

function isDatabase(value) {
  if (!value?.startsWith("jdbc:mysql://")) return false;
  try {
    const url = new URL(value.slice(5));
    return url.hostname && !url.hostname.endsWith(".invalid") &&
      !url.username && !url.password && !url.hash &&
      url.pathname === "/support_staging" && url.search === "?sslMode=VERIFY_IDENTITY";
  } catch {
    return false;
  }
}

export function check({ backend, web, admin }) {
  const errors = [];
  const rules = {
    backend: {
      SPRING_PROFILES_ACTIVE: value => value === "staging",
      MAIL_ENABLED: value => value === "false",
      SPRING_DATASOURCE_URL: isDatabase,
      SPRING_DATASOURCE_USERNAME: value => value?.trim() && !/^root$/i.test(value.trim()),
      SPRING_DATASOURCE_PASSWORD: value => value?.trim(),
      JWT_SECRET: value => {
        const key = Buffer.from(value || "", "base64");
        return key.length >= 32 && key.toString("base64") === value;
      },
    },
    web: { API_BASE_URL: isOrigin },
    admin: { API_BASE_URL: isOrigin, ADMIN_ORIGIN: isOrigin },
  };
  for (const [name, settings] of Object.entries({ backend, web, admin })) {
    for (const [key, valid] of Object.entries(rules[name])) {
      if (!valid(settings[key])) errors.push(name + ".env needs a valid " + key);
    }
    if (Object.keys(settings).some(key => !Object.hasOwn(rules[name], key))) {
      errors.push(name + ".env contains unexpected settings. Use only the template fields.");
    }
  }
  if (admin.API_BASE_URL !== web.API_BASE_URL) errors.push("API origins must match.");
  if (admin.ADMIN_ORIGIN && admin.ADMIN_ORIGIN === admin.API_BASE_URL) {
    errors.push("Use separate admin and backend origins.");
  }
  return errors;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const settings = {};
  for (const name of ["backend", "web", "admin"]) {
    try {
      settings[name] = parseEnv(readFileSync(new URL(name + ".env", import.meta.url), "utf8"));
    } catch {
      console.error("Cannot read " + name + ".env. See staging/README.md.");
      process.exitCode = 1;
    }
  }
  if (!process.exitCode) {
    const errors = check(settings);
    for (const problem of errors) console.error(problem);
    if (errors.length) process.exitCode = 1;
    else console.log("Staging file checks passed. No connections attempted.");
  }
}
