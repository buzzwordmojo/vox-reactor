"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

// A pretend workshop registration form. Lives above the pages so voice tools
// can fill it from anywhere, then navigate to /forms to show the result.

export type FieldKey =
  | "fullName"
  | "email"
  | "phone"
  | "workshop"
  | "session"
  | "partySize"
  | "experience"
  | "dietary"
  | "notes"
  | "agreeToTerms";

export interface FieldDef {
  key: FieldKey;
  label: string;
  required: boolean;
  kind: "text" | "email" | "tel" | "select" | "number" | "radio" | "textarea" | "checkbox";
  options?: string[];
  placeholder?: string;
  hint?: string;
}

export const FIELDS: FieldDef[] = [
  { key: "fullName", label: "Full name", required: true, kind: "text", placeholder: "Ada Lovelace" },
  { key: "email", label: "Email", required: true, kind: "email", placeholder: "ada@example.com" },
  { key: "phone", label: "Phone", required: false, kind: "tel", placeholder: "Optional" },
  {
    key: "workshop",
    label: "Workshop",
    required: true,
    kind: "select",
    options: ["Bookbinding basics", "Fountain pen care", "Field sketching"],
  },
  {
    key: "session",
    label: "Session",
    required: true,
    kind: "select",
    options: ["Saturday morning", "Saturday afternoon", "Sunday morning"],
  },
  { key: "partySize", label: "Number of people", required: true, kind: "number", hint: "1 to 6" },
  {
    key: "experience",
    label: "Experience level",
    required: false,
    kind: "radio",
    options: ["Beginner", "Intermediate", "Advanced"],
  },
  { key: "dietary", label: "Dietary needs", required: false, kind: "text", placeholder: "Optional — lunch is provided" },
  { key: "notes", label: "Anything else?", required: false, kind: "textarea" },
  { key: "agreeToTerms", label: "I agree to the (pretend) cancellation policy", required: true, kind: "checkbox" },
];

export const FIELD_BY_KEY = Object.fromEntries(FIELDS.map((f) => [f.key, f])) as Record<
  FieldKey,
  FieldDef
>;

export type FormValues = Record<FieldKey, string | boolean>;

const EMPTY: FormValues = {
  fullName: "",
  email: "",
  phone: "",
  workshop: "",
  session: "",
  partySize: "",
  experience: "",
  dietary: "",
  notes: "",
  agreeToTerms: false,
};

export interface FormIssue {
  key: FieldKey;
  label: string;
  problem: "missing" | "invalid";
  message: string;
}

export function validate(values: FormValues): FormIssue[] {
  const issues: FormIssue[] = [];
  for (const f of FIELDS) {
    const v = values[f.key];
    const empty = f.kind === "checkbox" ? v !== true : String(v).trim() === "";
    if (empty) {
      if (f.required) {
        issues.push({
          key: f.key,
          label: f.label,
          problem: "missing",
          message: f.kind === "checkbox" ? "Please tick this box" : `${f.label} is required`,
        });
      }
      continue;
    }
    if (f.key === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v))) {
      issues.push({ key: f.key, label: f.label, problem: "invalid", message: "That doesn't look like an email address" });
    }
    if (f.key === "partySize") {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 1 || n > 6) {
        issues.push({ key: f.key, label: f.label, problem: "invalid", message: "Choose between 1 and 6 people" });
      }
    }
  }
  return issues;
}

/** Match loose input ("bookbinding", "sat am") to a field's option. */
function matchOption(options: string[], raw: string): string | null {
  const q = raw.trim().toLowerCase().replace(/\bam\b/, "morning").replace(/\bpm\b/, "afternoon");
  const exact = options.find((o) => o.toLowerCase() === q);
  if (exact) return exact;
  const words = q.split(/\s+/).filter(Boolean);
  const hits = options.filter((o) => {
    const ol = o.toLowerCase().replace(/^sat\b/, "saturday");
    return words.every((w) => ol.includes(w.replace(/^sat$/, "saturday").replace(/^sun$/, "sunday")));
  });
  return hits.length === 1 ? hits[0] : null;
}

/** Coerce a value the model (or a person) supplied; null means "can't use it". */
export function coerce(key: FieldKey, raw: unknown): string | boolean | null {
  const f = FIELD_BY_KEY[key];
  if (f.kind === "checkbox") {
    if (typeof raw === "boolean") return raw;
    return /^(true|yes|y|agree|agreed|checked|1)$/i.test(String(raw).trim());
  }
  const s = String(raw ?? "").trim();
  if (f.options) return s === "" ? "" : matchOption(f.options, s);
  if (f.kind === "number") {
    if (s === "") return "";
    const n = Number(s.replace(/[^\d]/g, ""));
    return Number.isFinite(n) && n > 0 ? String(n) : null;
  }
  if (f.kind === "email") return s.replace(/\s+at\s+/i, "@").replace(/\s+dot\s+/gi, ".").replace(/\s+/g, "").toLowerCase();
  return s;
}

interface FormApi {
  values: FormValues;
  valuesRef: React.RefObject<FormValues>;
  issues: FormIssue[];
  /** Fields currently flagged for attention (cleared per-field once fixed) */
  attention: Set<FieldKey>;
  /** Bumps on every highlight so animations restart */
  attentionNonce: number;
  /** Field the page should scroll to and focus on its next render */
  pendingFocus: React.RefObject<FieldKey | null>;
  submitted: FormValues | null;
  set: (key: FieldKey, value: string | boolean) => void;
  setMany: (input: Record<string, unknown>) => { applied: FieldKey[]; rejected: { key: string; reason: string }[] };
  /** Flag every current issue and queue focus on the first one */
  highlight: () => FormIssue[];
  focus: (key: FieldKey) => void;
  submit: () => { ok: boolean; issues: FormIssue[] };
  reset: () => void;
}

const FormContext = createContext<FormApi | null>(null);

export function FormProvider({ children }: { children: ReactNode }) {
  const [values, setValues] = useState<FormValues>(EMPTY);
  const valuesRef = useRef<FormValues>(EMPTY);
  const [attention, setAttention] = useState<Set<FieldKey>>(new Set());
  const [attentionNonce, setNonce] = useState(0);
  const [submitted, setSubmitted] = useState<FormValues | null>(null);
  const pendingFocus = useRef<FieldKey | null>(null);

  const commit = useCallback((next: FormValues) => {
    valuesRef.current = next;
    setValues(next);
    // A field stops demanding attention the moment it's valid.
    const stillBad = new Set(validate(next).map((i) => i.key));
    setAttention((prev) => {
      const kept = [...prev].filter((k) => stillBad.has(k));
      return kept.length === prev.size ? prev : new Set(kept);
    });
  }, []);

  const set = useCallback(
    (key: FieldKey, value: string | boolean) => {
      setSubmitted(null);
      commit({ ...valuesRef.current, [key]: value });
    },
    [commit]
  );

  const setMany = useCallback(
    (input: Record<string, unknown>) => {
      const next = { ...valuesRef.current };
      const applied: FieldKey[] = [];
      const rejected: { key: string; reason: string }[] = [];
      for (const [key, raw] of Object.entries(input)) {
        if (!(key in FIELD_BY_KEY)) {
          rejected.push({ key, reason: "unknown field" });
          continue;
        }
        const k = key as FieldKey;
        const v = coerce(k, raw);
        if (v === null) {
          const opts = FIELD_BY_KEY[k].options;
          rejected.push({ key, reason: opts ? `must be one of: ${opts.join(", ")}` : "couldn't understand that value" });
          continue;
        }
        next[k] = v;
        applied.push(k);
      }
      if (applied.length) {
        setSubmitted(null);
        commit(next);
      }
      return { applied, rejected };
    },
    [commit]
  );

  const highlight = useCallback(() => {
    const issues = validate(valuesRef.current);
    setAttention(new Set(issues.map((i) => i.key)));
    setNonce((n) => n + 1);
    pendingFocus.current = issues[0]?.key ?? null;
    return issues;
  }, []);

  const focus = useCallback((key: FieldKey) => {
    pendingFocus.current = key;
    setNonce((n) => n + 1);
  }, []);

  const submit = useCallback(() => {
    const issues = highlight();
    if (issues.length === 0) {
      setSubmitted(valuesRef.current);
      pendingFocus.current = null;
    }
    return { ok: issues.length === 0, issues };
  }, [highlight]);

  const reset = useCallback(() => {
    setSubmitted(null);
    setAttention(new Set());
    commit(EMPTY);
  }, [commit]);

  const issues = useMemo(() => validate(values), [values]);

  const value = useMemo<FormApi>(
    () => ({
      values,
      valuesRef,
      issues,
      attention,
      attentionNonce,
      pendingFocus,
      submitted,
      set,
      setMany,
      highlight,
      focus,
      submit,
      reset,
    }),
    [values, issues, attention, attentionNonce, submitted, set, setMany, highlight, focus, submit, reset]
  );

  return <FormContext.Provider value={value}>{children}</FormContext.Provider>;
}

export function useForm(): FormApi {
  const ctx = useContext(FormContext);
  if (!ctx) throw new Error("useForm must be used inside <FormProvider>");
  return ctx;
}
