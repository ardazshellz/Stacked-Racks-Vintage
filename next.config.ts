import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The email text images read this font at runtime.
  outputFileTracingIncludes: { "/email/t": ["./assets/BigShoulders-Black.ttf"], "/email/callout": ["./assets/Poppins-SemiBold.ttf"] },
  images: {
    // The Hobby plan's image-optimisation quota ran out (Nov 2026): new photos returned 402 and showed as broken.
    // A custom loader skips Vercel's optimiser and points product photos at bounded WebP copies (lib/image-cdn.ts).
    loader: "custom",
    loaderFile: "./lib/image-cdn.ts",
    remotePatterns: [
      {
        protocol: "https",
        hostname: "hrtkcjpiglepsejntpnj.supabase.co",
        pathname: "/storage/v1/object/public/product-images/**",
      },
    ],
  },
  // Emails sent before Jan 2027 linked /products/<id>, which has no page. The item page sends any slug on to the real one.
  async redirects() {
    return [{ source: "/products/:id", destination: "/products/:id/item", permanent: false }];
  },
  async headers() {
    const contentSecurityPolicy = [
      "default-src 'self'",
      "base-uri 'self'",
      "form-action 'self' https://checkout.stripe.com",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://connect.facebook.net",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://*.supabase.co https://www.google-analytics.com https://www.facebook.com",
      "connect-src 'self' https://*.supabase.co https://www.google-analytics.com https://*.google-analytics.com https://www.facebook.com https://connect.facebook.net",
      "frame-src 'self' https://checkout.stripe.com https://js.stripe.com https://hooks.stripe.com",
      "upgrade-insecure-requests",
    ].join("; ");
    return [{ source: "/(.*)", headers: [
      { key: "Content-Security-Policy", value: contentSecurityPolicy },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self)" },
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
    ] }, {
      // Lets the admin's Purchased Stock tab show an invoice PDF in a pop-up; later rules override the ones above.
      source: "/api/admin-purchases/invoice",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
      ],
    }];
  },
};

export default nextConfig;
