import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  banSecondsLeft,
  clientIpFromHeaders,
  recordSecurityEvent,
  strike,
} from "@/lib/security-events";

/**
 * Edge security layer (Next.js 16 "proxy", formerly middleware).
 *
 *  1. Scanner / exploit-probe blocking (PHP-CGI CVE-2024-4577 style probes, .env/.git, wp-admin…)
 *  2. Header-smuggling defence (x-middleware-subrequest, the CVE-2025-29927 class of bypass)
 *  3. Per-IP flood protection with escalating temporary bans
 *  4. CSRF protection for state-changing API calls (custom header requirement)
 *  5. Request body size cap
 *  6. Security headers (CSP, HSTS, nosniff, Referrer/Permissions policy)
 *
 * Every block is reported to the shared security log (src/lib/security-events.ts), which the
 * admin portal's security monitor reads.
 */

const MINUTE = 60_000;

const LIMITS = {
  api: Number(process.env.RATE_LIMIT_API_PER_MIN ?? 240),
  scriptedApi: 40,
  auth: Number(process.env.RATE_LIMIT_AUTH_PER_MIN ?? 10),
  pages: 300,
};

const MAX_BODY_BYTES = 1_000_000;

// Which origins may embed the app in an <iframe>. Default allows HTTPS parents so hosted
// previews work; set FRAME_ANCESTORS="'self'" in a standalone deployment to forbid framing.
const FRAME_ANCESTORS = process.env.FRAME_ANCESTORS ?? "'self' https:";

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

const SCANNER_PATH =
  /\.(php\d?|phtml|asp|aspx|jsp|cgi)(\/|$)|\/(wp-admin|wp-login|wp-content|wp-includes|xmlrpc|phpmyadmin|pma|cgi-bin|vendor\/phpunit|\.env|\.git|\.svn|\.aws|\.ssh|server-status|actuator|boaform)/i;
// CVE-2024-4577: PHP-CGI argument injection via soft hyphen (%AD), e.g. "?%ADd+allow_url_include=1"
const SCANNER_QUERY = /%ad|\u00ad|allow_url_include|auto_prepend_file|<\?php|\.\.%2f|%2e%2e\//i;
const SCRIPTED_UA = /curl|wget|python-requests|python-urllib|aiohttp|httpx|go-http-client|java\/|libwww|scrapy|masscan|zgrab|nikto|sqlmap|nmap/i;

/** Fixed-window counter. Returns seconds until reset when over the limit, otherwise 0. */
function hit(key: string, limit: number, now: number): number {
  if (buckets.size > 10_000) for (const [k, b] of buckets) if (b.resetAt < now) buckets.delete(k);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + MINUTE });
    return 0;
  }
  bucket.count += 1;
  return bucket.count > limit ? Math.ceil((bucket.resetAt - now) / 1000) : 0;
}

function applySecurityHeaders(response: NextResponse): NextResponse {
  const h = response.headers;
  h.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      process.env.NODE_ENV === "development"
        ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
        : "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      `frame-ancestors ${FRAME_ANCESTORS}`,
    ].join("; "),
  );
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()");
  h.set("X-XSS-Protection", "0"); // legacy auditor is itself exploitable; CSP replaces it
  h.set("X-DNS-Prefetch-Control", "off");
  return response;
}

function reject(status: number, message: string, retryAfter?: number): NextResponse {
  const response = NextResponse.json({ error: message }, { status });
  if (retryAfter) response.headers.set("Retry-After", String(retryAfter));
  response.headers.set("Cache-Control", "no-store");
  return applySecurityHeaders(response);
}

export function proxy(request: NextRequest) {
  const now = Date.now();
  const { pathname, search } = request.nextUrl;
  const ip = clientIpFromHeaders(request.headers);
  const method = request.method.toUpperCase();
  const isApi = pathname.startsWith("/api/");
  const userAgent = request.headers.get("user-agent") ?? "";

  // Health checks from the hosting platform are never throttled.
  if (pathname === "/api/health") return applySecurityHeaders(NextResponse.next());

  // 1. Active ban
  const banned = banSecondsLeft(ip);
  if (banned) {
    recordSecurityEvent("banned_request", ip, pathname, "Request from a banned IP");
    return reject(429, "Too many requests from your network. Try again later.", banned);
  }

  // 2. Header smuggling: this internal header must never come from a client.
  if (request.headers.has("x-middleware-subrequest")) {
    recordSecurityEvent("header_smuggling", ip, pathname, "Client sent x-middleware-subrequest");
    strike(ip, 10, pathname);
    return reject(400, "Bad request.");
  }

  // 3. Vulnerability scanners & exploit probes (this app has no PHP, so these are always hostile)
  let decodedSearch = search;
  try {
    decodedSearch = decodeURIComponent(search);
  } catch {
    strike(ip, 5, pathname); // malformed encoding is itself suspicious
  }
  if (SCANNER_PATH.test(pathname) || SCANNER_QUERY.test(search) || SCANNER_QUERY.test(decodedSearch)) {
    recordSecurityEvent("scanner_probe", ip, `${pathname}${search}`.slice(0, 160), userAgent.slice(0, 100));
    strike(ip, 5, pathname);
    return reject(404, "Not found.");
  }

  // 4. Flood protection
  const scripted = !userAgent || SCRIPTED_UA.test(userAgent);
  if (isApi) {
    if (pathname.startsWith("/api/auth/login") || pathname.startsWith("/api/auth/register")) {
      const wait = hit(`auth:${ip}`, scripted ? Math.ceil(LIMITS.auth / 2) : LIMITS.auth, now);
      if (wait) {
        recordSecurityEvent("auth_rate_limited", ip, pathname, scripted ? "Scripted client" : "Browser");
        strike(ip, 2, pathname);
        return reject(429, "Too many sign-in attempts. Please wait a minute and try again.", wait);
      }
    }
    const wait = hit(`api:${ip}`, scripted ? LIMITS.scriptedApi : LIMITS.api, now);
    if (wait) {
      recordSecurityEvent("rate_limited", ip, pathname, scripted ? `Scripted client: ${userAgent.slice(0, 60)}` : "Browser");
      strike(ip, 1, pathname);
      return reject(429, "You're sending requests too quickly. Slow down for a moment.", wait);
    }
  } else {
    const wait = hit(`page:${ip}`, LIMITS.pages, now);
    if (wait) {
      recordSecurityEvent("rate_limited", ip, pathname, "Page flood");
      strike(ip, 1, pathname);
      return reject(429, "Too many requests. Please slow down.", wait);
    }
  }

  // 5. CSRF + body size for state-changing API calls
  if (isApi && method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    if (request.headers.get("x-requested-with") !== "StudyForge") {
      recordSecurityEvent("csrf_blocked", ip, pathname, `${method} without anti-forgery header`);
      strike(ip, 1, pathname);
      return reject(403, "Request blocked: missing anti-forgery header.");
    }
    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > MAX_BODY_BYTES) {
      recordSecurityEvent("body_too_large", ip, pathname, `${length} bytes`);
      return reject(413, "Request body too large.");
    }
  }

  const response = NextResponse.next();
  if (isApi) response.headers.set("Cache-Control", "no-store");
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Cache-Control", "no-store");
  }
  return applySecurityHeaders(response);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
