export type DescribedError = {
  message: string;
  hint?: string;
};

export function describeError(error: unknown): DescribedError {
  const body = (error as { body?: { message?: string; hint?: string } })?.body;
  if (body?.message) return { message: body.message, hint: body.hint };

  if (error instanceof Error) {
    return {
      message: error.message,
      hint: "The request to the cluster did not complete. Check your network or VPN connection.",
    };
  }

  return { message: "Something went wrong loading this page." };
}
