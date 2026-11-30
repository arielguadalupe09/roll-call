// Uppercase letters + digits, excluding ambiguous characters (0/O, 1/I).
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Always has a letter, so a code can never be mistaken for an all-digit
// student number (both are accepted wherever a student is looked up).
export function generateStudentCode(length = 7): string {
  for (;;) {
    let code = "";
    for (let i = 0; i < length; i++) {
      code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    }
    if (/[A-Z]/.test(code)) return code;
  }
}

export function generateSessionToken(): string {
  return crypto.randomUUID().replace(/-/g, "");
}
