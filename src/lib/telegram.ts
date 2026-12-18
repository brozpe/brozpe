export async function sendTelegramOrderAlert(params: {
  orderId: string;
  businessName: string;
  amount: number;
  chatId?: string | null;
}) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = params.chatId || process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  const text =
    `🔔 *New Payment Request*\n` +
    `Business: *${params.businessName}*\n` +
    `Amount: *₹${params.amount.toFixed(2)}*\n` +
    `Order: \`${params.orderId}\``;

  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '✅ Approve (Paid)', callback_data: `approve:${params.orderId}` },
              { text: '❌ Reject', callback_data: `reject:${params.orderId}` },
            ],
          ],
        },
      }),
    });
  } catch (err) {
    console.error('Failed to send Telegram alert:', err);
  }
}
