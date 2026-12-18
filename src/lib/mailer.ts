import nodemailer from 'nodemailer';

export async function sendPaymentEmail(params: {
  to: string | null | undefined;
  businessName: string;
  orderId: string;
  amount: number;
  status: string;
  utr?: string | null;
  verifiedVia?: string | null;
}) {
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!user || !pass || !params.to) return;

  try {
    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT ?? 587);
    const transporter = host
      ? nodemailer.createTransport({
          host,
          port,
          secure: port === 465,
          auth: { user, pass },
        })
      : nodemailer.createTransport({
          service: 'gmail',
          auth: { user, pass },
        });

    const isPaid = params.status === 'PAID';
    const subject = `${isPaid ? '✅ Payment Received' : '❌ Payment Failed'}: ₹${params.amount.toFixed(2)} (${params.businessName})`;

    await transporter.sendMail({
      from: `"BrozPe Alerts" <${user}>`,
      to: params.to,
      subject,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden;">
          <div style="background: #111827; color: #ffffff; padding: 16px 24px;">
            <h2 style="margin: 0; font-size: 18px;">BrozPe Payment Update</h2>
          </div>
          <div style="padding: 24px; color: #111827;">
            <p style="margin: 0 0 12px;">Business: <strong>${params.businessName}</strong></p>
            <p style="margin: 0 0 12px;">Amount: <strong style="font-size: 20px;">₹${params.amount.toFixed(2)}</strong></p>
            <p style="margin: 0 0 12px;">Status: <strong style="color: ${isPaid ? '#059669' : '#dc2626'};">${params.status}</strong></p>
            <p style="margin: 0 0 8px; font-size: 13px; color: #4b5563;">Order ID: <code>${params.orderId}</code></p>
            ${params.utr ? `<p style="margin: 0 0 8px; font-size: 13px; color: #4b5563;">UTR: <code>${params.utr}</code></p>` : ''}
            ${params.verifiedVia ? `<p style="margin: 0; font-size: 13px; color: #4b5563;">Verified Via: ${params.verifiedVia}</p>` : ''}
          </div>
        </div>
      `,
    });
  } catch (err) {
    console.error('Failed to send payment email:', err);
  }
}
