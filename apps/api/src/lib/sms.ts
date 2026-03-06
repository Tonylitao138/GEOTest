/**
 * 阿里云短信发送模块
 * 文档: https://help.aliyun.com/document_detail/101414.html
 * 使用 OpenAPI SDK: @alicloud/dysmsapi20170525
 */

const ALI_ACCESS_KEY_ID = process.env.ALI_SMS_ACCESS_KEY_ID || '';
const ALI_ACCESS_KEY_SECRET = process.env.ALI_SMS_ACCESS_KEY_SECRET || '';
const ALI_SMS_SIGN_NAME = process.env.ALI_SMS_SIGN_NAME || 'GEO系统';
const ALI_SMS_TEMPLATE_CODE = process.env.ALI_SMS_TEMPLATE_CODE || '';

function isConfigured(): boolean {
  return !!(ALI_ACCESS_KEY_ID && ALI_ACCESS_KEY_SECRET && ALI_SMS_TEMPLATE_CODE);
}

/**
 * 使用阿里云 REST API 发送短信（无需额外 SDK，直接 HMAC-SHA256 签名）
 * 参考: https://help.aliyun.com/document_detail/101343.html
 */
async function sendViAliCloud(phone: string, code: string): Promise<void> {
  const crypto = await import('crypto');

  const params: Record<string, string> = {
    AccessKeyId: ALI_ACCESS_KEY_ID,
    Action: 'SendSms',
    Format: 'JSON',
    PhoneNumbers: phone,
    SignName: ALI_SMS_SIGN_NAME,
    SignatureMethod: 'HMAC-SHA1',
    SignatureNonce: crypto.randomBytes(16).toString('hex'),
    SignatureVersion: '1.0',
    TemplateCode: ALI_SMS_TEMPLATE_CODE,
    TemplateParam: JSON.stringify({ code }),
    Timestamp: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    Version: '2017-05-25',
  };

  // 按字典序排序并编码
  const sortedKeys = Object.keys(params).sort();
  const canonicalQueryString = sortedKeys
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
    .join('&');

  const stringToSign = `POST&${encodeURIComponent('/')}&${encodeURIComponent(canonicalQueryString)}`;
  const hmac = crypto.createHmac('sha1', ALI_ACCESS_KEY_SECRET + '&');
  const signature = hmac.update(stringToSign).digest('base64');

  const body = new URLSearchParams({ ...params, Signature: signature });

  const response = await fetch('https://dysmsapi.aliyuncs.com/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const result = await response.json() as { Code: string; Message: string };

  if (result.Code !== 'OK') {
    throw new Error(`阿里云短信发送失败: ${result.Code} - ${result.Message}`);
  }
}

export async function sendSmsCode(phone: string, code: string): Promise<void> {
  if (!isConfigured()) {
    // 开发环境：仅打印日志，不实际发送
    console.log(`[SMS] 未配置阿里云，跳过发送。验证码: ${code} -> ${phone}`);
    return;
  }

  await sendViAliCloud(phone, code);
}
