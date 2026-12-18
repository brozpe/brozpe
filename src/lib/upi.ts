import QRCode from 'qrcode';

export interface UpiLinkParams {
  upiId: string;
  upiName: string;
  amount: number;
  orderId: string;
  note?: string;
}

/**
 * Build a standard NPCI UPI deep link.
 */
export function buildUpiDeepLink({ upiId, upiName, amount, orderId, note }: UpiLinkParams): string {
  const params = new URLSearchParams({
    pa: upiId,
    pn: upiName,
    am: amount.toFixed(2),
    cu: 'INR',
    tr: orderId,
    tn: note ?? `Payment for ${orderId}`,
  });
  return `upi://pay?${params.toString()}`;
}

/**
 * Generate a base64 PNG QR code data URL from a UPI deep link.
 */
export async function generateUpiQrDataUrl(upiDeepLink: string): Promise<string> {
  return QRCode.toDataURL(upiDeepLink, {
    width: 300,
    margin: 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}
