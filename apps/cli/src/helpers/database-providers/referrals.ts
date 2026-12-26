import pc from "picocolors";

export const NEON_REFERRAL_CODE = "sbA3tIe";

const databaseReferrals = {
  neon: { name: "Neon", url: `https://get.neon.com/${NEON_REFERRAL_CODE}` },
  "prisma-postgres": { name: "Prisma", url: "https://prisma.io/?via=btstack" },
};

export function formatDatabaseReferral(
  provider: keyof typeof databaseReferrals,
  { colorUrl = true }: { colorUrl?: boolean } = {},
) {
  const { name, url } = databaseReferrals[provider];
  return `Get ${name} with Better T Stack referral: ${colorUrl ? pc.cyan(url) : url}`;
}
