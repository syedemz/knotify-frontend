/**
 * Unit tests for src/state/auth/AuthProvider.tsx
 *
 * Acceptance criteria covered (story 1.8):
 * - silent-refresh happy path: status becomes 'authenticated', session populated.
 * - silent-refresh failure fallthrough: status becomes 'unauthenticated'.
 * - signOut clears the query cache (queryClient.clear() called after cognitoClient.signOut()).
 * - useAuth() throws when called outside AuthProvider.
 *
 * Acceptance criteria covered (story 17.F2.3):
 * - registerForPushNotifications is called once when status transitions to 'authenticated'.
 * - registerForPushNotifications is NOT called again on remount.
 */

import React from "react";
import { renderHook, act, waitFor } from "@testing-library/react-native";

// ── push registration mock ─────────────────────────────────────────────────

const mockRegisterForPushNotifications = jest.fn<Promise<string | null>, []>(
  () => Promise.resolve(null),
);

const mockUnregisterPushToken = jest.fn<Promise<void>, []>(() => Promise.resolve());

jest.mock("@/services/push/expoPush", () => ({
  registerForPushNotifications: (...args: unknown[]) =>
    mockRegisterForPushNotifications(...(args as [])),
  unregisterPushToken: (...args: unknown[]) => mockUnregisterPushToken(...(args as [])),
}));

// ── cognitoClient mock ─────────────────────────────────────────────────────

const mockRefreshSession = jest.fn();
const mockSignIn = jest.fn();
const mockSignOut = jest.fn<Promise<void>, []>(() => Promise.resolve());
const mockSignInWithGoogle = jest.fn();

jest.mock("@/services/auth/cognitoClient", () => ({
  cognitoClient: {
    refreshSession: (...args: unknown[]) => mockRefreshSession(...args),
    signIn: (...args: unknown[]) => mockSignIn(...args),
    signInWithGoogle: (...args: unknown[]) => mockSignInWithGoogle(...args),
    signOut: (...args: unknown[]) => mockSignOut(...(args as [])),
  },
}));

// ── image cache mock ───────────────────────────────────────────────────────

const mockClearMemoryCache = jest.fn();
const mockClearDiskCache = jest.fn(() => Promise.resolve(true));

jest.mock("expo-image", () => ({
  Image: {
    clearMemoryCache: () => mockClearMemoryCache(),
    clearDiskCache: () => mockClearDiskCache(),
  },
}));

// ── queryClient mock ───────────────────────────────────────────────────────

const mockQueryClientClear = jest.fn();

jest.mock("@tanstack/react-query", () => {
  const actual = jest.requireActual<typeof import("@tanstack/react-query")>(
    "@tanstack/react-query",
  );
  return {
    ...actual,
    useQueryClient: () => ({ clear: mockQueryClientClear }),
  };
});

// ── Import under test (after mocks) ───────────────────────────────────────

import { AuthProvider, useAuth } from "@/state/auth/AuthProvider";
import { QueryProvider } from "@/state/query/QueryProvider";
import type { SessionTokens } from "@/services/auth/cognitoClient";

// ── Fixtures ───────────────────────────────────────────────────────────────

const MOCK_TOKENS: SessionTokens = {
  accessToken: "access-token-abc",
  idToken: "id-token-xyz",
};

// ── Wrapper ────────────────────────────────────────────────────────────────

function makeWrapper() {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(
      QueryProvider,
      null,
      React.createElement(AuthProvider, null, children),
    );
}

// ── Setup / teardown ───────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  mockRegisterForPushNotifications.mockResolvedValue(null);
});

// ── Outside provider ───────────────────────────────────────────────────────

describe("useAuth", () => {
  it("given no AuthProvider, when useAuth is called, then throws", () => {
    const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => renderHook(() => useAuth())).toThrow(
      "useAuth must be used within AuthProvider",
    );
    consoleSpy.mockRestore();
  });
});

// ── Silent-refresh happy path ──────────────────────────────────────────────

describe("AuthProvider silent-refresh happy path", () => {
  beforeEach(() => {
    mockRefreshSession.mockResolvedValue(MOCK_TOKENS);
  });

  it("given a valid refresh token, when AuthProvider mounts, then status becomes 'authenticated'", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });

    // Initially loading.
    expect(result.current.status).toBe("loading");

    await waitFor(() => {
      expect(result.current.status).toBe("authenticated");
    });
  });

  it("given a valid refresh token, when AuthProvider mounts, then session is populated", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });

    await waitFor(() => {
      expect(result.current.session).toEqual(MOCK_TOKENS);
    });
  });

  it("given a non-JWT idToken, when profileComplete is read, then it is false (decode failure → safe default)", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });

    await waitFor(() => {
      expect(result.current.status).toBe("authenticated");
    });

    // MOCK_TOKENS.idToken is "id-token-xyz" — not a valid JWT. Decode fails
    // gracefully and returns false (user re-enters onboarding = safe default).
    expect(result.current.profileComplete).toBe(false);
  });
});

// ── JWT claim decode (custom:profile_complete) ────────────────────────────

/**
 * Builds a mock JWT with the given payload object. Signature is a fixed
 * placeholder — the decoder only parses the middle segment.
 */
function makeJwt(payload: Record<string, unknown>): string {
  const toBase64Url = (s: string): string => {
    // globalThis.btoa is available in Node 16+ and in Hermes.
    const b64 = (globalThis as unknown as { btoa: (v: string) => string }).btoa(s);
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const header = toBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = toBase64Url(JSON.stringify(payload));
  return `${header}.${body}.signature`;
}

describe("AuthProvider profileComplete JWT claim decode", () => {
  it("given claim is boolean true, when profileComplete is read, then it is true", async () => {
    mockRefreshSession.mockResolvedValue({
      accessToken: "access",
      idToken: makeJwt({ "custom:profile_complete": true, sub: "u1" }),
    });
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    expect(result.current.profileComplete).toBe(true);
  });

  it("given claim is string 'true', when profileComplete is read, then it is true (Cognito custom attrs are stringly typed)", async () => {
    mockRefreshSession.mockResolvedValue({
      accessToken: "access",
      idToken: makeJwt({ "custom:profile_complete": "true", sub: "u1" }),
    });
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    expect(result.current.profileComplete).toBe(true);
  });

  it("given claim is string 'false', when profileComplete is read, then it is false", async () => {
    mockRefreshSession.mockResolvedValue({
      accessToken: "access",
      idToken: makeJwt({ "custom:profile_complete": "false", sub: "u1" }),
    });
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    expect(result.current.profileComplete).toBe(false);
  });

  it("given claim is absent, when profileComplete is read, then it is false", async () => {
    mockRefreshSession.mockResolvedValue({
      accessToken: "access",
      idToken: makeJwt({ sub: "u1", iat: 1700000000 }),
    });
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    expect(result.current.profileComplete).toBe(false);
  });

  it("given a malformed token (not 3 segments), when profileComplete is read, then it is false", async () => {
    mockRefreshSession.mockResolvedValue({
      accessToken: "access",
      idToken: "not.a.valid.jwt.with.too.many.dots",
    });
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    expect(result.current.profileComplete).toBe(false);
  });

  it("given a token with non-JSON payload, when profileComplete is read, then it is false", async () => {
    // "aGVsbG8" is base64url for "hello" — valid base64 but not JSON.
    mockRefreshSession.mockResolvedValue({
      accessToken: "access",
      idToken: "header.aGVsbG8.sig",
    });
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    expect(result.current.profileComplete).toBe(false);
  });
});

describe("AuthProvider userSub (story 18.F1.2)", () => {
  it("given the ID token carries a sub, then userSub is that sub", async () => {
    mockRefreshSession.mockResolvedValue({
      accessToken: "access",
      idToken: makeJwt({ sub: "user-123" }),
    });
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    expect(result.current.userSub).toBe("user-123");
  });

  it("given a token that cannot be read, then userSub is null", async () => {
    mockRefreshSession.mockResolvedValue({ accessToken: "access", idToken: "id-token-xyz" });
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    expect(result.current.userSub).toBeNull();
  });
});

// ── Silent-refresh failure fallthrough ────────────────────────────────────

describe("AuthProvider silent-refresh failure fallthrough", () => {
  it("given refreshSession throws, when AuthProvider mounts, then status becomes 'unauthenticated'", async () => {
    mockRefreshSession.mockRejectedValue(new Error("Token expired"));

    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });

    await waitFor(() => {
      expect(result.current.status).toBe("unauthenticated");
    });
  });

  it("given refreshSession returns null, when AuthProvider mounts, then status becomes 'unauthenticated'", async () => {
    mockRefreshSession.mockResolvedValue(null);

    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });

    await waitFor(() => {
      expect(result.current.status).toBe("unauthenticated");
    });
  });

  it("given refreshSession returns null, when AuthProvider mounts, then session is null", async () => {
    mockRefreshSession.mockResolvedValue(null);

    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });

    await waitFor(() => {
      expect(result.current.session).toBeNull();
    });
  });
});

// ── signOut clears the query cache ────────────────────────────────────────

describe("AuthProvider signOut", () => {
  it("given an authenticated session, when signOut is called, then cognitoClient.signOut is called before queryClient.clear", async () => {
    mockRefreshSession.mockResolvedValue(MOCK_TOKENS);

    const callOrder: string[] = [];
    mockSignOut.mockImplementation(async () => {
      callOrder.push("cognitoSignOut");
    });
    mockQueryClientClear.mockImplementation(() => {
      callOrder.push("queryClientClear");
    });

    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });

    await waitFor(() => {
      expect(result.current.status).toBe("authenticated");
    });

    await act(async () => {
      await result.current.signOut();
    });

    expect(callOrder).toEqual(["cognitoSignOut", "queryClientClear"]);
  });

  it("given an authenticated session, when signOut is called, then the push token is unregistered before the Cognito sign-out", async () => {
    mockRefreshSession.mockResolvedValue(MOCK_TOKENS);
    const callOrder: string[] = [];
    mockUnregisterPushToken.mockImplementation(async () => {
      callOrder.push("unregisterPush");
    });
    mockSignOut.mockImplementation(async () => {
      callOrder.push("cognitoSignOut");
    });

    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });
    await waitFor(() => {
      expect(result.current.status).toBe("authenticated");
    });

    await act(async () => {
      await result.current.signOut();
    });

    expect(callOrder).toEqual(["unregisterPush", "cognitoSignOut"]);
  });

  it("given an authenticated session, when signOut is called, then status becomes 'unauthenticated'", async () => {
    mockRefreshSession.mockResolvedValue(MOCK_TOKENS);

    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });

    await waitFor(() => {
      expect(result.current.status).toBe("authenticated");
    });

    await act(async () => {
      await result.current.signOut();
    });

    expect(result.current.status).toBe("unauthenticated");
  });

  it("given an authenticated session, when signOut is called, then queryClient.clear() is called once", async () => {
    mockRefreshSession.mockResolvedValue(MOCK_TOKENS);

    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });

    await waitFor(() => {
      expect(result.current.status).toBe("authenticated");
    });

    await act(async () => {
      await result.current.signOut();
    });

    expect(mockQueryClientClear).toHaveBeenCalledTimes(1);
  });
});

describe("AuthProvider signOut clears the image cache", () => {
  it("given an authenticated session, when signOut is called, then expo-image's memory and disk caches are both cleared", async () => {
    mockRefreshSession.mockResolvedValue(MOCK_TOKENS);

    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });

    await waitFor(() => {
      expect(result.current.status).toBe("authenticated");
    });

    await act(async () => {
      await result.current.signOut();
    });

    expect(mockClearMemoryCache).toHaveBeenCalledTimes(1);
    expect(mockClearDiskCache).toHaveBeenCalledTimes(1);
  });
});

describe("AuthProvider signOut when the remote sign-out fails", () => {
  it("given cognito signOut rejects, when signOut is called, then local state is still cleared and the error propagates", async () => {
    mockRefreshSession.mockResolvedValue(MOCK_TOKENS);
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });
    await waitFor(() => {
      expect(result.current.status).toBe("authenticated");
    });
    mockSignOut.mockRejectedValueOnce(new Error("NotAuthorizedException"));
    mockQueryClientClear.mockClear();

    let thrown: unknown;
    await act(async () => {
      try {
        await result.current.signOut();
      } catch (err) {
        thrown = err;
      }
    });

    expect(thrown).toBeInstanceOf(Error);
    expect(mockQueryClientClear).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe("unauthenticated");
  });
});

// ── Push-token registration on authenticated transition (story 17.F2.3) ───

describe("AuthProvider push-token registration", () => {
  it("given a successful silent-refresh, when status becomes authenticated, then registerForPushNotifications is called once", async () => {
    mockRefreshSession.mockResolvedValue(MOCK_TOKENS);

    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });

    await waitFor(() => {
      expect(result.current.status).toBe("authenticated");
    });

    // Allow the fire-and-forget effect to settle.
    await act(async () => {
      await Promise.resolve();
    });

    expect(mockRegisterForPushNotifications).toHaveBeenCalledTimes(1);
  });

  it("given status is authenticated, when the hook remounts, then registerForPushNotifications is NOT called again", async () => {
    mockRefreshSession.mockResolvedValue(MOCK_TOKENS);

    const { result, rerender } = renderHook(() => useAuth(), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => {
      expect(result.current.status).toBe("authenticated");
    });

    await act(async () => {
      await Promise.resolve();
    });

    const callCountAfterFirstMount = mockRegisterForPushNotifications.mock.calls.length;
    expect(callCountAfterFirstMount).toBe(1);

    // Trigger a remount of the hook consumer (the wrapper stays mounted,
    // simulating a navigation stack remount).
    rerender({});

    await act(async () => {
      await Promise.resolve();
    });

    // Must still be 1 — the sentinel prevents double-registration.
    expect(mockRegisterForPushNotifications).toHaveBeenCalledTimes(1);
  });

  it("given refresh fails, when status is unauthenticated, then registerForPushNotifications is NOT called", async () => {
    mockRefreshSession.mockRejectedValue(new Error("Token expired"));

    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });

    await waitFor(() => {
      expect(result.current.status).toBe("unauthenticated");
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(mockRegisterForPushNotifications).not.toHaveBeenCalled();
  });
});

// ── Google sign-in (story 18.F1.1) ─────────────────────────────────────────

describe("AuthProvider signInWithGoogle", () => {
  it("given Google sign-in succeeds, when called, then status never becomes loading and ends authenticated", async () => {
    mockRefreshSession.mockResolvedValueOnce(null).mockResolvedValue(MOCK_TOKENS);
    mockSignInWithGoogle.mockResolvedValue("signedIn");
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.status).toBe("unauthenticated"));

    const seen: string[] = [];
    let outcome: string | undefined;
    await act(async () => {
      const pending = result.current.signInWithGoogle();
      seen.push(result.current.status);
      outcome = await pending;
    });
    seen.push(result.current.status);

    expect(outcome).toBe("signedIn");
    expect(seen).toEqual(["unauthenticated", "authenticated"]);
    expect(result.current.session).toEqual(MOCK_TOKENS);
  });

  it("given the browser is closed, when called, then the state stays unauthenticated", async () => {
    mockRefreshSession.mockResolvedValue(null);
    mockSignInWithGoogle.mockResolvedValue("cancelled");
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.status).toBe("unauthenticated"));

    let outcome: string | undefined;
    await act(async () => {
      outcome = await result.current.signInWithGoogle();
    });

    expect(outcome).toBe("cancelled");
    expect(result.current.status).toBe("unauthenticated");
    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
  });

  it("given Google sign-in fails, when called, then the error reaches the caller and the state is unchanged", async () => {
    mockRefreshSession.mockResolvedValue(null);
    mockSignInWithGoogle.mockRejectedValue(new Error("rejected"));
    const { result } = renderHook(() => useAuth(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.status).toBe("unauthenticated"));

    await act(async () => {
      await expect(result.current.signInWithGoogle()).rejects.toThrow("rejected");
    });

    expect(result.current.status).toBe("unauthenticated");
  });
});
