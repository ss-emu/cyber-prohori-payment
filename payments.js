/**
 * Provider adapter boundary.
 * Live integration intentionally remains disabled until merchant credentials
 * and the provider's current merchant-specific API specification are supplied.
 * Never mark an order paid based only on a browser redirect or user-entered TrxID.
 */
export function providerReady(provider) {
  if (provider === 'bkash') {
    return Boolean(process.env.BKASH_USERNAME && process.env.BKASH_PASSWORD &&
      process.env.BKASH_APP_KEY && process.env.BKASH_APP_SECRET && process.env.BKASH_BASE_URL);
  }
  if (provider === 'nagad') {
    return Boolean(process.env.NAGAD_MERCHANT_ID && process.env.NAGAD_PUBLIC_KEY &&
      process.env.NAGAD_PRIVATE_KEY && process.env.NAGAD_BASE_URL);
  }
  return false;
}

export async function initiatePayment(_provider, _order) {
  // Implement against the approved merchant's official API contract here.
  // Provider-specific signing, token handling, callback verification and
  // server-side status/amount/order matching must be completed before go-live.
  throw new Error('Gateway adapter is not configured. Obtain merchant credentials and the official integration specification first.');
}
