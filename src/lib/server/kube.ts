import { homedir } from "node:os";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { AppsV1Api, CoreV1Api, KubeConfig } from "@kubernetes/client-node";
import { error } from "@sveltejs/kit";
import { getRequestEvent } from "$app/server";
import { env } from "$env/dynamic/private";
import type { ContextRef } from "$lib/types";

export const CONTEXT_COOKIE = "kube_ctx";

function expandTilde(p: string): string {
  const trimmed = p.trim();
  if (trimmed === "~") return homedir();
  if (trimmed.startsWith("~/")) return resolve(homedir(), trimmed.slice(2));
  return resolve(trimmed);
}

function configuredSources(): Array<{ env: string; file: string }> {
  const sources: Array<{ env: string; file: string }> = [];

  for (const [key, value] of Object.entries(env)) {
    const match = /^KUBECONFIG_(.+)$/.exec(key);
    if (!match || !value?.trim()) continue;
    sources.push({ env: match[1].toUpperCase(), file: expandTilde(value) });
  }
  sources.sort((a, b) => a.env.localeCompare(b.env));

  if (sources.length === 0) {
    const fallback =
      env.KUBECONFIG?.trim() || resolve(homedir(), ".kube/config");
    for (const file of fallback.split(":").filter(Boolean)) {
      sources.push({ env: "", file: expandTilde(file) });
    }
  }

  return sources;
}

function protectedPatterns(): string[] {
  return (env.PROTECTED_ENVS ?? "prod")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function isProtected(...names: string[]): boolean {
  const patterns = protectedPatterns();
  return names.some((name) =>
    patterns.some((p) => name.toLowerCase().includes(p)),
  );
}

function loadFile(file: string): KubeConfig | null {
  if (!existsSync(file)) return null;
  try {
    const kc = new KubeConfig();
    kc.loadFromFile(file);
    return kc;
  } catch {
    return null;
  }
}

export function listContextRefs(): ContextRef[] {
  const refs: ContextRef[] = [];

  for (const source of configuredSources()) {
    const kc = loadFile(source.file);
    if (!kc) continue;

    const currentContext = kc.getCurrentContext();

    for (const context of kc.getContexts()) {
      const envLabel = source.env || context.name;
      const cluster = kc.getCluster(context.cluster);
      refs.push({
        id: `${envLabel}#${context.name}`,
        env: envLabel,
        file: source.file,
        context: context.name,
        cluster: context.cluster,
        user: context.user,
        server: cluster?.server ?? "unknown",
        protected: isProtected(envLabel, context.name, context.cluster),
        isDefault: context.name === currentContext,
      });
    }
  }

  return refs;
}

function defaultContextRef(refs: ContextRef[]): ContextRef | undefined {
  const preferred = env.DEFAULT_ENV?.trim().toUpperCase();
  if (preferred) {
    const match = refs.find(
      (r) => r.env.toUpperCase() === preferred && r.isDefault,
    );
    if (match) return match;
  }
  return (
    refs.find((r) => r.isDefault && !r.protected) ??
    refs.find((r) => r.isDefault) ??
    refs[0]
  );
}

export function activeContextRef(): ContextRef {
  const refs = listContextRefs();

  if (refs.length === 0) {
    error(500, {
      message: "No usable kubeconfig found.",
      hint: "Set KUBECONFIG_DEV (and optionally KUBECONFIG_PROD) in .env to point at your kubeconfig files. See .env.example.",
    });
  }

  const requested = getRequestEvent().cookies.get(CONTEXT_COOKIE);
  const chosen = requested ? refs.find((r) => r.id === requested) : undefined;

  return chosen ?? defaultContextRef(refs)!;
}

export type KubeClients = {
  core: CoreV1Api;
  apps: AppsV1Api;
  ref: ContextRef;
};

export function kubeConfigFor(ref: ContextRef): KubeConfig {
  const kc = loadFile(ref.file);

  if (!kc) {
    error(500, {
      message: `Cannot read kubeconfig for environment ${ref.env}.`,
      hint: `The file ${ref.file} is missing or unreadable.`,
    });
  }

  kc.setCurrentContext(ref.context);
  return kc;
}

export function clientsFor(ref: ContextRef): KubeClients {
  const kc = kubeConfigFor(ref);

  return {
    core: kc.makeApiClient(CoreV1Api),
    apps: kc.makeApiClient(AppsV1Api),
    ref,
  };
}

export function activeClients(): KubeClients {
  return clientsFor(activeContextRef());
}

function statusOf(err: unknown): number | undefined {
  const e = err as {
    code?: unknown;
    statusCode?: unknown;
    response?: { statusCode?: unknown };
  };
  for (const candidate of [e?.code, e?.statusCode, e?.response?.statusCode]) {
    if (typeof candidate === "number") return candidate;
  }
  return undefined;
}

function apiStatusOf(err: unknown): { message?: string; reason?: string } {
  const body = (err as { body?: unknown })?.body;
  if (!body) return {};
  try {
    const parsed = typeof body === "string" ? JSON.parse(body) : body;
    const { message, reason } = parsed as { message?: unknown; reason?: unknown };
    return {
      message: typeof message === "string" ? message : undefined,
      reason: typeof reason === "string" ? reason : undefined,
    };
  } catch {
    return { message: typeof body === "string" ? body : undefined };
  }
}

const REQUEST_TIMEOUT_MS = Number(env.KUBE_TIMEOUT_MS ?? 15000);

class KubeTimeout extends Error {}

function withTimeout<T>(promise: Promise<T>, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new KubeTimeout(`timed out after ${REQUEST_TIMEOUT_MS}ms`)),
      REQUEST_TIMEOUT_MS,
    );

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export async function callK8s<T>(
  ref: ContextRef,
  what: string,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    return await withTimeout(fn(), what);
  } catch (err) {
    if (err instanceof KubeTimeout) {
      error(504, {
        message: `Timed out trying to ${what}.`,
        hint: `${ref.server} did not respond within ${REQUEST_TIMEOUT_MS}ms. Check your network or VPN connection, or raise KUBE_TIMEOUT_MS.`,
      });
    }

    if (err && typeof err === "object" && "status" in err && "body" in err)
      throw err;

    const status = statusOf(err);
    const { message: apiMessage, reason } = apiStatusOf(err);
    const where = `${ref.env} (${ref.context})`;

    if (status === 401) {
      error(401, {
        message: `Not authenticated against ${where}.`,
        hint: `The credentials in ${ref.file} were rejected. They may have expired.`,
      });
    }

    if (status === 403) {
      error(403, {
        message: `Not allowed to ${what} in ${where}.`,
        hint:
          apiMessage ??
          "The kubeconfig user lacks RBAC permission for this operation.",
      });
    }

    if (status === 404) {
      error(404, {
        message: `Could not ${what} - not found in ${where}.`,
        hint: apiMessage,
      });
    }

    if (status === 409 && reason === "AlreadyExists") {
      error(409, {
        message: `Could not ${what} - it already exists in ${where}.`,
        hint: apiMessage,
      });
    }

    if (status === 409) {
      error(409, {
        message: `Could not ${what} - it changed outside this UI since you loaded it.`,
        hint: "Reload the page to see the current values, then reapply your edit.",
      });
    }

    const cause = err instanceof Error ? err.message : String(err);
    if (
      /ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|fetch failed|socket hang up/i.test(
        cause,
      )
    ) {
      error(503, {
        message: `Cannot reach the ${where} cluster.`,
        hint: `${ref.server} did not respond. Check your network or VPN connection.`,
      });
    }

    error(status && status >= 400 && status < 600 ? status : 500, {
      message: `Failed to ${what} in ${where}.`,
      hint: apiMessage ?? cause,
    });
  }
}
