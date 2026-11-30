/**
 * Lectura y validación de variables de entorno.
 * Nunca imprime valores secretos: los errores solo nombran la variable.
 */
export interface Env {
  gmailUser: string;
  gmailAppPassword: string;
  geminiApiKey: string;
  geminiModel: string;
  /** Respaldo 1 (GitHub Models). En Actions puede ser el GITHUB_TOKEN. */
  githubModelsToken?: string;
  githubModelsModel: string;
  /** Respaldo 2 (Groq). */
  groqApiKey?: string;
  groqModel: string;
  /** Pagos (opcionales): van primero en la cadena si tienen clave. */
  anthropicApiKey?: string;
  anthropicModel: string;
  openaiApiKey?: string;
  openaiModel: string;
}

export const GEMINI_MODEL_POR_DEFECTO = "gemini-3.6-flash";
export const GITHUB_MODELS_MODEL_POR_DEFECTO = "openai/gpt-4.1-mini";
export const GROQ_MODEL_POR_DEFECTO = "openai/gpt-oss-120b";
export const ANTHROPIC_MODEL_POR_DEFECTO = "claude-haiku-5-5";
export const OPENAI_MODEL_POR_DEFECTO = "gpt-6-luna";

export class EnvError extends Error {
  readonly faltantes: string[];
  constructor(faltantes: string[]) {
    super(
      `Faltan variables de entorno: ${faltantes.join(", ")}. ` +
        "En local van en .env (ver .env.example); en GitHub Actions, en los Secrets del repo.",
    );
    this.name = "EnvError";
    this.faltantes = faltantes;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function leerEnv(fuente: Record<string, string | undefined> = process.env): Env {
  const valor = (k: string) => fuente[k]?.trim() || undefined;
  const requeridas = ["GMAIL_USER", "GMAIL_APP_PASSWORD", "GEMINI_API_KEY"] as const;
  const faltantes = requeridas.filter((k) => !valor(k));
  if (faltantes.length > 0) throw new EnvError([...faltantes]);

  const gmailUser = valor("GMAIL_USER")!;
  if (!EMAIL_RE.test(gmailUser)) {
    throw new Error("GMAIL_USER no parece una dirección de email válida.");
  }

  return {
    gmailUser,
    // Google muestra la contraseña de aplicación en 4 grupos con espacios; IMAP/SMTP la quieren sin espacios.
    gmailAppPassword: valor("GMAIL_APP_PASSWORD")!.replace(/\s+/g, ""),
    geminiApiKey: valor("GEMINI_API_KEY")!,
    geminiModel: valor("GEMINI_MODEL") ?? GEMINI_MODEL_POR_DEFECTO,
    githubModelsToken: valor("GH_MODELS_TOKEN") ?? valor("GITHUB_TOKEN"),
    githubModelsModel: valor("GH_MODELS_MODEL") ?? GITHUB_MODELS_MODEL_POR_DEFECTO,
    groqApiKey: valor("GROQ_API_KEY"),
    groqModel: valor("GROQ_MODEL") ?? GROQ_MODEL_POR_DEFECTO,
    anthropicApiKey: valor("ANTHROPIC_API_KEY"),
    anthropicModel: valor("ANTHROPIC_MODEL") ?? ANTHROPIC_MODEL_POR_DEFECTO,
    openaiApiKey: valor("OPENAI_API_KEY"),
    openaiModel: valor("OPENAI_MODEL") ?? OPENAI_MODEL_POR_DEFECTO,
  };
}

export type EnvGmail = Pick<Env, "gmailUser" | "gmailAppPassword">;

/** Solo Gmail (para `npm run digest`, que no usa los modelos). */
export function leerEnvGmail(fuente: Record<string, string | undefined> = process.env): EnvGmail {
  const valor = (k: string) => fuente[k]?.trim() || undefined;
  const faltantes = (["GMAIL_USER", "GMAIL_APP_PASSWORD"] as const).filter((k) => !valor(k));
  if (faltantes.length > 0) throw new EnvError([...faltantes]);
  const gmailUser = valor("GMAIL_USER")!;
  if (!EMAIL_RE.test(gmailUser)) throw new Error("GMAIL_USER no parece una dirección de email válida.");
  return { gmailUser, gmailAppPassword: valor("GMAIL_APP_PASSWORD")!.replace(/\s+/g, "") };
}

export type EnvModelos =Pick<Env, "geminiApiKey" | "geminiModel" | "githubModelsToken" | "githubModelsModel" | "groqApiKey" | "groqModel" | "anthropicApiKey" | "anthropicModel" | "openaiApiKey" | "openaiModel">;

/** Solo lo que necesitan los modelos (para `npm run eval`, que no toca Gmail). */
export function leerEnvModelos(fuente: Record<string, string | undefined> = process.env): EnvModelos {
  const valor = (k: string) => fuente[k]?.trim() || undefined;
  if (!valor("GEMINI_API_KEY")) throw new EnvError(["GEMINI_API_KEY"]);
  return {
    geminiApiKey: valor("GEMINI_API_KEY")!,
    geminiModel: valor("GEMINI_MODEL") ?? GEMINI_MODEL_POR_DEFECTO,
    githubModelsToken: valor("GH_MODELS_TOKEN") ?? valor("GITHUB_TOKEN"),
    githubModelsModel: valor("GH_MODELS_MODEL") ?? GITHUB_MODELS_MODEL_POR_DEFECTO,
    groqApiKey: valor("GROQ_API_KEY"),
    groqModel: valor("GROQ_MODEL") ?? GROQ_MODEL_POR_DEFECTO,
    anthropicApiKey: valor("ANTHROPIC_API_KEY"),
    anthropicModel: valor("ANTHROPIC_MODEL") ?? ANTHROPIC_MODEL_POR_DEFECTO,
    openaiApiKey: valor("OPENAI_API_KEY"),
    openaiModel: valor("OPENAI_MODEL") ?? OPENAI_MODEL_POR_DEFECTO,
  };
}
