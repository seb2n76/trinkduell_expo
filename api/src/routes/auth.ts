/**
 * Auth-Routen: Login, Registrierung, Logout, Passwort vergessen/zuruecksetzen,
 * Passwort aendern, Session-Abruf.
 */

import { Hono } from "hono";
import type { AppEnv, DbUser } from "../types";
import { hashPassword, needsRehash, verifyPassword } from "../auth/password";
import { isTokenRevoked, signToken, verifyToken } from "../auth/jwt";
import { sendPasswordResetEmail } from "../email";
import {
  authenticate,
  enrichOwnProfile,
  getJsonBody,
} from "../middleware";
import { clearRateLimit, HOUR, MINUTE, rateLimit } from "../rateLimit";
import {
  EMAIL_PATTERN,
  generateUniqueId,
  LIMITS,
  randomInt,
  USERNAME_PATTERN,
  validateText,
} from "../validation";
import {
  getPasswordHash,
  getUserByEmail,
  getUserById,
  getUserForLogin,
  isUsernameTaken,
  saveUser,
  setPasswordAndClearResetCode,
  setPasswordResetCode,
  updatePasswordHashOnly,
} from "../db/users";

export const authRoutes = new Hono<AppEnv>();

const GENERIC_RESET_RESPONSE = {
  message:
    "Falls ein Konto mit dieser E-Mail existiert, haben wir einen Reset-Code verschickt. Schau auch im Spam-Ordner nach.",
};

// Login
authRoutes.post(
  "/login",
  rateLimit({
    scope: "login",
    ipMax: 100,
    accountMax: 10,
    windowMs: 15 * MINUTE,
    accountKey: (_c, body) =>
      typeof body.emailOrUsername === "string" ? body.emailOrUsername : undefined,
  }),
  async (c) => {
    const body = getJsonBody(c);
    const { emailOrUsername, password } = body;

    if (
      typeof emailOrUsername !== "string" ||
      typeof password !== "string" ||
      !emailOrUsername ||
      !password
    ) {
      return c.json({ error: "E-Mail/Username und Passwort werden benötigt." }, 400);
    }

    if (emailOrUsername.length > LIMITS.email.max || password.length > LIMITS.password.max) {
      return c.json({ error: "Ungültige Anmeldedaten!" }, 400);
    }

    const matchedUser = await getUserForLogin(c.env.DB, emailOrUsername);
    if (!matchedUser || !matchedUser.password) {
      return c.json({ error: "Ungültige Anmeldedaten!" }, 401);
    }

    const isPasswordValid = await verifyPassword(password, matchedUser.password);
    if (!isPasswordValid) {
      return c.json({ error: "Ungültige Anmeldedaten!" }, 401);
    }

    // Sperre erst nach dem Passwort pruefen (kein Enumerations-Orakel).
    if (matchedUser.banned) {
      return c.json(
        { error: "Dein Account wurde gesperrt. Wende dich an den Support." },
        403
      );
    }

    // Transparentes Re-Hashing, wenn der gespeicherte Hash weniger Iterationen
    // hat als aktuell gefordert.
    if (needsRehash(matchedUser.password)) {
      const upgraded = await hashPassword(password);
      await updatePasswordHashOnly(c.env.DB, matchedUser.id, upgraded);
    }

    await clearRateLimit(c.env.DB, `login:acct:${emailOrUsername.trim().toLowerCase()}`);

    const token = await signToken(matchedUser.id, c.env);
    return c.json({ user: enrichOwnProfile(c.env, matchedUser), token });
  }
);

// Register
authRoutes.post(
  "/register",
  rateLimit({ scope: "register", ipMax: 20, windowMs: HOUR }),
  async (c) => {
    const body = getJsonBody(c);
    const { username, email, password } = body;

    if (!username || !email || !password) {
      return c.json({ error: "Alle Felder müssen ausgefüllt sein." }, 400);
    }

    const nameCheck = validateText(username, "Username", {
      ...LIMITS.username,
      pattern: USERNAME_PATTERN,
      patternHint:
        "Username darf nur Buchstaben, Zahlen, Punkt, Bindestrich und Unterstrich enthalten.",
    });
    if (!nameCheck.ok) return c.json({ error: nameCheck.error }, 400);

    const emailCheck = validateText(email, "E-Mail Adresse", {
      max: LIMITS.email.max,
      pattern: EMAIL_PATTERN,
      patternHint: "Bitte gib eine gültige E-Mail Adresse ein.",
    });
    if (!emailCheck.ok) return c.json({ error: emailCheck.error }, 400);

    if (typeof password !== "string" || password.length < LIMITS.password.min) {
      return c.json(
        { error: `Passwort muss mindestens ${LIMITS.password.min} Zeichen lang sein.` },
        400
      );
    }
    if (password.length > LIMITS.password.max) {
      return c.json({ error: "Passwort ist zu lang." }, 400);
    }

    const cleanUsername = nameCheck.value;
    const cleanEmail = emailCheck.value.toLowerCase();

    const [existingEmail, nameTaken] = await Promise.all([
      getUserByEmail(c.env.DB, cleanEmail),
      isUsernameTaken(c.env.DB, cleanUsername),
    ]);

    if (existingEmail) {
      return c.json({ error: "Ein Account mit dieser E-Mail existiert bereits!" }, 400);
    }
    if (nameTaken) {
      return c.json({ error: "Dieser Username ist bereits vergeben!" }, 400);
    }

    const hashedPassword = await hashPassword(password);
    const newUserId = generateUniqueId("user");
    const newUser: DbUser = {
      id: newUserId,
      name: cleanUsername,
      email: cleanEmail,
      password: hashedPassword,
      avatar: null,
      title: "Neuling",
      selected_title: "Neuling",
      rank: "Unranked",
      points: 0,
      alcoholGrams: 0,
      achievements: [],
      level: 1,
      active_quest: null,
      banned: false,
      gamePoints: 0,
      sessionValidAfter: null,
    };

    await saveUser(c.env.DB, newUser);
    const token = await signToken(newUser.id, c.env);

    return c.json({ user: enrichOwnProfile(c.env, newUser), token }, 201);
  }
);

// Logout (stateless JWT)
authRoutes.post("/logout", (c) => {
  return c.json({ success: true });
});

// Forgot Password
authRoutes.post(
  "/forgot-password",
  rateLimit({
    scope: "forgot",
    ipMax: 40,
    accountMax: 5,
    windowMs: HOUR,
    accountKey: (_c, body) => (typeof body.email === "string" ? body.email : undefined),
  }),
  async (c) => {
    const body = getJsonBody(c);
    const email = body.email;
    if (typeof email !== "string" || !email) {
      return c.json({ error: "E-Mail Adresse wird benötigt." }, 400);
    }

    const user = await getUserByEmail(c.env.DB, email);
    if (!user) {
      return c.json(GENERIC_RESET_RESPONSE);
    }

    const code = String(randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    await setPasswordResetCode(c.env.DB, user.id, code, expiresAt);

    const emailSent = await sendPasswordResetEmail(c.env, user.email, code);
    if (!emailSent) {
      if (c.env.ENVIRONMENT === "test") {
        // Testsuite liest den Code aus dem Log (tests/auth.test.js).
        // Niemals in Produktion loggen!
        console.warn(
          `[Auth] E-Mail-Versand nicht verfügbar. Reset-Code für ${user.email}: ${code} ` +
            `(gültig 15 Minuten — wird bewusst NICHT an den Client ausgeliefert)`
        );
      } else {
        console.warn(
          `[Auth] E-Mail-Versand nicht verfügbar (Reset-Anfrage für Konto ${user.id}).`
        );
      }
    }

    return c.json(GENERIC_RESET_RESPONSE);
  }
);

// Reset Password
authRoutes.post(
  "/reset-password",
  rateLimit({
    scope: "reset",
    ipMax: 60,
    accountMax: 10,
    windowMs: HOUR,
    accountKey: (_c, body) => (typeof body.email === "string" ? body.email : undefined),
  }),
  async (c) => {
    const body = getJsonBody(c);
    const { email, code, newPassword } = body;

    if (!email || !code || !newPassword) {
      return c.json({ error: "E-Mail, Code und neues Passwort werden benötigt." }, 400);
    }
    if (typeof newPassword !== "string" || newPassword.length < LIMITS.password.min) {
      return c.json(
        { error: `Passwort muss mindestens ${LIMITS.password.min} Zeichen lang sein.` },
        400
      );
    }
    if (newPassword.length > LIMITS.password.max) {
      return c.json({ error: "Passwort ist zu lang." }, 400);
    }

    const INVALID = { error: "Ungültiger oder abgelaufener Code." };
    if (typeof email !== "string") {
      return c.json(INVALID, 400);
    }

    const user = await getUserByEmail(c.env.DB, email);
    if (!user) {
      return c.json(INVALID, 400);
    }

    const { verifyPasswordResetCode } = await import("../db/users");
    const result = await verifyPasswordResetCode(c.env.DB, user.id, String(code).trim());
    if (!result.valid) {
      if (result.reason === "too_many_attempts") {
        return c.json(
          {
            error:
              "Zu viele Fehlversuche. Der Code wurde gesperrt — fordere einen neuen an.",
          },
          400
        );
      }
      return c.json(INVALID, 400);
    }

    const hashedPassword = await hashPassword(newPassword);
    await setPasswordAndClearResetCode(c.env.DB, user.id, hashedPassword);

    await Promise.all([
      clearRateLimit(c.env.DB, `login:acct:${user.email.toLowerCase()}`),
      clearRateLimit(c.env.DB, `login:acct:${user.name.toLowerCase()}`),
    ]);

    return c.json({ success: true });
  }
);

// Change Password (logged in)
authRoutes.post(
  "/change-password",
  authenticate,
  rateLimit({
    scope: "changepw",
    ipMax: 60,
    accountMax: 10,
    windowMs: 15 * MINUTE,
    accountKey: (c) => c.get("userId"),
  }),
  async (c) => {
    const body = getJsonBody(c);
    const { currentPassword, newPassword } = body;

    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      !currentPassword ||
      !newPassword
    ) {
      return c.json({ error: "Aktuelles und neues Passwort werden benötigt." }, 400);
    }
    if (currentPassword.length > LIMITS.password.max) {
      return c.json({ error: "Das aktuelle Passwort ist falsch." }, 401);
    }
    if (newPassword.length < LIMITS.password.min) {
      return c.json(
        { error: `Passwort muss mindestens ${LIMITS.password.min} Zeichen lang sein.` },
        400
      );
    }
    if (newPassword.length > LIMITS.password.max) {
      return c.json({ error: "Passwort ist zu lang." }, 400);
    }
    if (newPassword === currentPassword) {
      return c.json({ error: "Das neue Passwort muss sich vom alten unterscheiden." }, 400);
    }

    const user = c.get("user");
    const currentHash = await getPasswordHash(c.env.DB, user.id);
    const isCurrentValid = currentHash ? await verifyPassword(currentPassword, currentHash) : false;
    if (!isCurrentValid) {
      return c.json({ error: "Das aktuelle Passwort ist falsch." }, 401);
    }

    const hashedPassword = await hashPassword(newPassword);
    await setPasswordAndClearResetCode(c.env.DB, user.id, hashedPassword);

    const token = await signToken(user.id, c.env);

    await Promise.all([
      clearRateLimit(c.env.DB, `changepw:acct:${user.id.toLowerCase()}`),
      clearRateLimit(c.env.DB, `login:acct:${user.email.toLowerCase()}`),
      clearRateLimit(c.env.DB, `login:acct:${user.name.toLowerCase()}`),
    ]);

    return c.json({ success: true, token });
  }
);

// Get Session
authRoutes.get("/session", async (c) => {
  const authHeader = c.req.header("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return c.json(null);
  }

  const token = authHeader.substring(7);
  let payload;
  try {
    payload = await verifyToken(token, c.env);
  } catch {
    return c.json(null);
  }

  if (!payload) {
    return c.json(null);
  }

  const user = await getUserById(c.env.DB, payload.sub);
  if (!user || isTokenRevoked(payload, user)) {
    return c.json(null);
  }

  return c.json({ user: enrichOwnProfile(c.env, user), token });
});
