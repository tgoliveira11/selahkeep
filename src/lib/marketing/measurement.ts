export const publicHome = "https://www.selahkeep.com/";
export const measurementPath = "/public-view";

export function measurementId() {
  const id = process.env.GA4_MEASUREMENT_ID;
  return process.env.VERCEL_ENV === "production" &&
    id &&
    /^G-[A-Z0-9]{10}$/.test(id)
    ? id
    : null;
}
