// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: what a password, key, token or code in a text looks like, and taking it out.
// Needs: nothing of PulseWise's own.
// Gives: scrubSecrets, holdsSecret.

/*
 * Secrets never leave Claude's own context through PulseWise: not to the small model (organiseList, shortenLong), not
 * into a name, heading or label on the bar, not into a file. Each kind below is put as "[code]"; a flag or a NAME= keeps
 * its name. The same kinds are scrubbed by progress_files.py (_scrub) before a job file is written.
 */
const SECRETS: [RegExp, string][] = [
  // The value after an owner-code or check-code flag, quoted or bare.
  [/(--(?:owner|check)-code)(?:\s+|=)(?!--)('[^']*'|"[^"]*"|\S+)/gi, '$1 [code]'],
  // NAME=value where the name says it is a code, token, key, secret or password (OWNER_CODE='...').
  [/\b([A-Z][A-Z0-9_]*(?:CODE|TOKEN|KEY|SECRET|PASSWORD|PASS))\s*=\s*('[^']*'|"[^"]*"|\S+)/g, '$1=[code]'],
  [/\b(password|passwd|token|secret|api[_-]?key)(\s*[=:]\s*)('[^']*'|"[^"]*"|\S+)/gi, '$1$2[code]'],
  // The owner code's shape: one word starting with "!".
  [/(^|[\s'"(=`])![A-Za-z0-9_]{3,}(?![A-Za-z0-9_])/g, '$1[code]'],
  // Keys with a known prefix.
  [/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{12,}/g, '[code]'],
  [/\bgh[pousr]_[A-Za-z0-9]{12,}/g, '[code]'],
  [/\bxox[abpr]-[A-Za-z0-9-]{10,}/g, '[code]'],
  // Long runs of mixed letters and digits (keys, tokens).
  [/\b(?=[A-Za-z0-9]*\d)(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{24,}\b/g, '[code]'],
]

/** Text with every code, password, key or token in it put as "[code]". */
export const scrubSecrets = (text: string) => SECRETS.reduce((t, [re, to]) => t.replace(re, to), text)

/** True when the text holds something scrubSecrets would hide. */
export const holdsSecret = (text: string) => scrubSecrets(text) !== text
