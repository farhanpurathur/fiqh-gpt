/** Shared types for the dynamic "human in the loop" clarification cards. */

export type ClarifyFieldType = "single" | "multi" | "number" | "text";

export type ClarifyOption = {
  value: string;
  label: string;
  hint?: string;
};

export type ClarifyField = {
  id: string;
  label: string;
  help?: string;
  type: ClarifyFieldType;
  options?: ClarifyOption[];
  placeholder?: string;
  unit?: string;
  optional?: boolean;
};

export type ClarifySpec = {
  needed: boolean;
  title?: string;
  note?: string;
  fields: ClarifyField[];
};

export type ClarifyAnswers = Record<string, string | string[]>;

const ALLOWED: ClarifyFieldType[] = ["single", "multi", "number", "text"];

function str(value: unknown, max = 160): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Defensively normalises whatever the model returned into a safe spec. */
export function normaliseSpec(raw: unknown): ClarifySpec {
  const empty: ClarifySpec = { needed: false, fields: [] };
  if (!raw || typeof raw !== "object") return empty;
  const obj = raw as Record<string, unknown>;

  const rawFields = Array.isArray(obj["fields"]) ? obj["fields"] : [];
  const fields: ClarifyField[] = [];

  rawFields.slice(0, 5).forEach((item, index) => {
    if (!item || typeof item !== "object") return;
    const f = item as Record<string, unknown>;
    const label = str(f["label"], 200);
    if (!label) return;
    const type = (ALLOWED.includes(f["type"] as ClarifyFieldType)
      ? f["type"]
      : "single") as ClarifyFieldType;

    const rawOptions = Array.isArray(f["options"]) ? f["options"] : [];
    const options: ClarifyOption[] = rawOptions
      .slice(0, 8)
      .map((o) => {
        if (typeof o === "string") return { value: o, label: o };
        if (o && typeof o === "object") {
          const oo = o as Record<string, unknown>;
          const optLabel = str(oo["label"], 120);
          if (!optLabel) return null;
          const hint = str(oo["hint"], 160);
          return {
            value: str(oo["value"], 120) || optLabel,
            label: optLabel,
            ...(hint ? { hint } : {}),
          };
        }
        return null;
      })
      .filter(Boolean) as ClarifyOption[];

    if ((type === "single" || type === "multi") && options.length < 2) return;

    const help = str(f["help"], 240);
    const placeholder = str(f["placeholder"], 120);
    const unit = str(f["unit"], 24);

    fields.push({
      id: str(f["id"], 60) || `q${index + 1}`,
      label,
      type,
      ...(help ? { help } : {}),
      ...(options.length ? { options } : {}),
      ...(placeholder ? { placeholder } : {}),
      ...(unit ? { unit } : {}),
      optional: f["optional"] === true,
    });
  });

  if (obj["needed"] !== true || fields.length === 0) return empty;

  const title = str(obj["title"], 120);
  const note = str(obj["note"], 300);

  return {
    needed: true,
    ...(title ? { title } : {}),
    ...(note ? { note } : {}),
    fields,
  };
}

/** Turns the user's card answers into a short note appended to their question. */
export function answersNote(spec: ClarifySpec, answers: ClarifyAnswers): string {
  const lines: string[] = [];
  for (const field of spec.fields) {
    const value = answers[field.id];
    const text = Array.isArray(value) ? value.join(", ") : (value ?? "").toString().trim();
    if (!text) continue;
    lines.push(`- ${field.label} ${field.unit ? `(${field.unit})` : ""}: ${text}`.replace("  ", " "));
  }
  if (lines.length === 0) return "";
  return `\n\nAdditional details I confirmed:\n${lines.join("\n")}`;
}
