import * as https from "node:https";
import type { KubeConfig } from "@kubernetes/client-node";
import { kubeConfigFor } from "./kube";
import type { ContextRef } from "$lib/types";

export const PROXY_TIMEOUT_MS = 6000;

export async function getJson(
  kc: KubeConfig,
  url: URL,
  timeoutMs = PROXY_TIMEOUT_MS,
): Promise<unknown> {
  const options: https.RequestOptions = {
    hostname: url.hostname,
    port: url.port || 443,
    path: url.pathname + url.search,
    method: "GET",
    timeout: timeoutMs,
  };

  await kc.applyToHTTPSOptions(options);

  return new Promise((resolve, reject) => {
    const request = https.request(options, (response) => {
      const status = response.statusCode ?? 0;
      if (status >= 400) {
        response.resume();
        reject(new Error(`HTTP ${status}`));
        return;
      }

      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => (body += chunk));
      response.on("end", () => {
        try {
          resolve(JSON.parse(body));
        } catch (err) {
          reject(err);
        }
      });
    });

    request.on("timeout", () => request.destroy(new Error("request timed out")));
    request.on("error", reject);
    request.end();
  });
}

export function apiServerUrl(ref: ContextRef, path: string): URL | null {
  const kc = kubeConfigFor(ref);
  const server = kc.getCurrentCluster()?.server;
  if (!server) return null;
  return new URL(`${server.replace(/\/$/, "")}${path}`);
}
