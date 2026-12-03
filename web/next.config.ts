import * as fs from "node:fs";
import * as path from "node:path";
import type { NextConfig } from "next";

// The Python backend reads the monorepo-root .env directly. Next.js only
// auto-loads .env from its own app dir, so NEXT_PUBLIC_* keys (e.g. the
// Mapbox token) live there too without this — pull them in so we keep one
// source of truth for shared secrets.
const rootEnv = path.resolve(process.cwd(), "../.env");
if (fs.existsSync(rootEnv)) {
  for (const line of fs.readFileSync(rootEnv, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*(NEXT_PUBLIC_[A-Z0-9_]+)\s*=\s*(.*)$/);
    if (m && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, "");
    }
  }
}

const API_TARGET = process.env.API_BASE ?? "http://127.0.0.1:8765";

const nextConfig: NextConfig = {
  // Hosts allowed to load Next.js dev resources (HMR, /_next/* chunks). Without
  // this, requests from the Mac's Tailscale name/IP are blocked by Next 16's
  // dev-origin guard, leaving the iPhone client stuck on skeletons because
  // dev-only assets never finish loading. The ts.net entry must be "**":
  // the MagicDNS name is <machine>.<tailnet>.ts.net (two labels in front
  // of ts.net) and Next's "*" matches exactly one label, so "*.ts.net"
  // never matched it and the phone got skeletons over Tailscale.
  allowedDevOrigins: [
    "zhans-macbook-pro",
    // Bonjour/mDNS name — the phone bookmark uses this so it survives
    // DHCP giving the Mac a new IP; without it the .local origin is
    // blocked and the phone sees skeletons only.
    "zhans-macbook-pro.local",
    "**.ts.net",
    "100.110.119.107",
    // Local Wi-Fi IP — phone-on-LAN access during dev.
    "192.168.1.227",
    // Loopback — desktop browsers hitting http://127.0.0.1:3001 or
    // http://localhost:3001 during dev. Without these, /_next/* dev
    // chunks 404/blocked and the page hydrates with empty skeletons.
    "127.0.0.1",
    "localhost",
  ],
  // Hide the floating "N" route-info badge in dev — we view this on the
  // iPhone where the badge crowds the bottom-left corner.
  devIndicators: false,
  experimental: {
    // Dev rewrite proxy kills upstream requests after 30s by default.
    // POST /api/sync/garmin blocks for ~1-2 min (garmin_sync subprocess +
    // 120-day ledger rebuild), so the proxy returned 500 "socket hang up"
    // to the phone while the backend finished fine and logged 200 — Setup
    // showed "Last attempt succeeded" AND a red 500 at once. Give slow
    // sync/AI endpoints 3 minutes.
    proxyTimeout: 180_000,
  },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API_TARGET}/api/:path*` },
      // OAuth start + callback live on the FastAPI server (Google's
      // registered redirect URI points at :8765 directly), but the link
      // the user clicks comes from the Next page, so we need to proxy
      // the start handler through too. Without this, /oauth/google/start
      // hits Next and 404s before redirecting to Google.
      { source: "/oauth/:path*", destination: `${API_TARGET}/oauth/:path*` },
    ];
  },
};

export default nextConfig;
