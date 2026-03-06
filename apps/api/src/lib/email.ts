import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 465,
  secure: (Number(process.env.SMTP_PORT) || 465) === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

function isConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendVerificationCode(to: string, code: string): Promise<void> {
  if (!isConfigured()) {
    console.log(`[Email] SMTP 未配置，跳过发送。验证码: ${code} -> ${to}`);
    return;
  }

  await transporter.sendMail({
    from: `"GEO 系统" <${process.env.SMTP_USER}>`,
    to,
    subject: `【GEO】您的验证码：${code}`,
    html: `
      <div style="max-width:480px;margin:0 auto;font-family:system-ui,sans-serif;padding:32px;background:#f9fafb;border-radius:12px;">
        <h2 style="color:#0f172a;margin:0 0 8px;">GEO 验证码</h2>
        <p style="color:#64748b;font-size:14px;margin:0 0 24px;">请使用以下验证码完成操作，有效期 10 分钟：</p>
        <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:20px;text-align:center;margin:0 0 24px;">
          <span style="font-size:32px;font-weight:700;letter-spacing:8px;color:#0ea5e9;">${code}</span>
        </div>
        <p style="color:#94a3b8;font-size:12px;margin:0;">如非本人操作，请忽略此邮件。</p>
      </div>
    `,
  });
}
